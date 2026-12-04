/**
 * xMatrix routing's retained decision records, read back as what it was asked and what it
 * answered. The Hub stores one record when a reading starts (its whole input)
 * and one when it ends (the answers, or why it failed); both carry the same
 * decision id, so a reading is the pair.
 */

import { asOpaqueErrorCode, asOpaqueFailureReason, type LaunchPlacementCandidate, type OpaqueErrorCode, type OpaqueFailureReason } from "@xmatrix/protocol";

type Json = Record<string, unknown>;

export type JevOption = {
  handle: string;
  /** What the option offers, in a reader's words. */
  title: string;
  detail?: string;
  probability?: number;
  selected: boolean;
};

/** `model`: the routing model that answered this step, when the record names it. */
export type JevQuestion = { key: string; label: string; instructions?: string; model?: string; options: JevOption[] };

export type JevContextMessage = { sentAt?: string; body: string };

export type JevReading = {
  decisionId: string;
  at?: string;
  status: "pending" | "succeeded" | "failed";
  failureCode?: OpaqueErrorCode;
  failureReason?: OpaqueFailureReason;
  /** The mention this reading is about, when Jev read a mention. */
  summon?: string;
  message?: string;
  channel?: string;
  context: JevContextMessage[];
  contextTruncated: boolean;
  questions: JevQuestion[];
  refs: string[];
};

const object = (value: unknown): Json | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Json : undefined;
const text = (value: unknown) => typeof value === "string" && value.trim() ? value : undefined;

const QUESTION_LABELS: Record<string, string> = {
  harness: "Harness", modelEffort: "Model", workspace: "Location", placement: "Machine",
};

function questionLabel(key: string): string {
  if (key === "intent") return "Request";
  return QUESTION_LABELS[key] ?? key;
}

/** An option's criteria is either a description (intent, placement) or a JSON
 *  object the Hub built from its candidates (harness, model, location). */
function describeOption(handle: string, criteria: unknown): Pick<JevOption, "title" | "detail"> {
  const raw = typeof criteria === "string" ? criteria : JSON.stringify(criteria);
  let parsed: Json | undefined;
  try { parsed = object(JSON.parse(raw)); } catch { parsed = undefined; }
  if (!parsed) {
    const name = handle.replace(/^placement_/u, "");
    return { title: name === "stationary" ? "Stays on" : name === "any" ? "Any, laptops too" : name.charAt(0).toUpperCase() + name.slice(1), detail: raw };
  }
  if (text(parsed.harness)) {
    const models = Array.isArray(parsed.models) ? parsed.models.filter(text) : [];
    const descriptions = Array.isArray(parsed.descriptions) ? parsed.descriptions.filter(text) : [];
    return { title: String(parsed.harness), detail: [...descriptions, models.length ? `models: ${models.join(", ")}` : ""].filter(Boolean).join(" · ") || undefined };
  }
  if ("model" in parsed) {
    const model = parsed.default === true || !text(parsed.model) ? "Harness default" : String(parsed.model);
    const effort = text(parsed.effort);
    return { title: effort ? `${model} · ${effort}` : model,
      detail: [text(parsed.description), effort ? text(parsed.effortDescription) : undefined].filter(Boolean).join(" · ") || undefined };
  }
  const place = text(parsed.repo) ?? text(parsed.canonicalCwd);
  if (place || text(parsed.description)) {
    return { title: place ?? String(parsed.description),
      detail: [place ? text(parsed.description) : undefined, text(parsed.machine)].filter(Boolean).join(" · ") || undefined };
  }
  return { title: handle, detail: raw };
}

/** A fit score: the harness it rates (the JSON its instructions end with)
 *  and its ordered levels, the one nearest the score being the answer. */
function scoreQuestion(key: string, question: Json, levels: unknown[], answer: Json | undefined, model: string | undefined): JevQuestion {
  const instructions = text(question.instructions);
  let rated: Json | undefined;
  try { rated = object(JSON.parse(instructions?.slice(instructions.indexOf("{")) ?? "")); } catch { rated = undefined; }
  const harness = text(rated?.harness);
  const probabilities = object(answer?.probabilities) ?? {};
  // The level drawn as the answer is the one Jev weighed most, so its share is the one shown beside it.
  const weighed = Object.entries(probabilities).filter(([, value]) => typeof value === "number" && Number.isFinite(value))
    .sort((left, right) => (right[1] as number) - (left[1] as number))[0];
  const score = weighed ? Number(weighed[0]) : typeof answer?.score === "number" && Number.isFinite(answer.score)
    ? Math.round(answer.score) : undefined;
  const options = levels.map((level, index) => {
    const [title, ...detail] = (text(level) ?? `Level ${index}`).split(": ");
    const probability = probabilities[String(index)];
    return { handle: String(index), title: title!, ...(detail.length ? { detail: detail.join(": ") } : {}), selected: score === index,
      ...(typeof probability === "number" && Number.isFinite(probability) ? { probability } : {}) };
  });
  return { key, label: harness ? `Fit · ${harness}` : "Fit", ...(instructions ? { instructions } : {}), ...(model ? { model } : {}), options };
}

function questionsOf(input: Json | undefined, answers: Json | undefined, model: string | undefined): JevQuestion[] {
  const questions = object(input?.questions) ?? {};
  return Object.entries(questions).flatMap(([key, value]) => {
    const question = object(value);
    if (question?.type === "score" && Array.isArray(question.criteria)) {
      return [scoreQuestion(key, question, question.criteria, object(answers?.[key]), model)];
    }
    const criteria = object(question?.criteria);
    if (!question || !criteria) return [];
    const answer = object(answers?.[key]);
    const probabilities = object(answer?.probabilities) ?? {};
    const options = Object.entries(criteria).map(([handle, offered]) => {
      const probability = probabilities[handle];
      return { handle, ...describeOption(handle, offered), selected: answer?.choice === handle,
        ...(typeof probability === "number" && Number.isFinite(probability) ? { probability } : {}) };
    });
    // The answer first, then the rest by how strongly Jev weighed them.
    options.sort((left, right) => Number(right.selected) - Number(left.selected) ||
      (right.probability ?? -1) - (left.probability ?? -1));
    return [{ key, label: questionLabel(key), instructions: text(question.instructions), ...(model ? { model } : {}), options }];
  });
}

/** Pairs started and finished records by decision id, oldest reading first. */
export function jevReadings(records: Array<{ refId: string; payload: unknown }>): JevReading[] {
  const byDecision = new Map<string, { started?: Json; finished?: Json; refs: string[] }>();
  for (const { refId, payload } of records) {
    const record = object(payload);
    const decisionId = text(record?.decisionId) ?? refId.split(":").slice(1, -1).join(":");
    if (!record || !decisionId) continue;
    const entry = byDecision.get(decisionId) ?? { refs: [] };
    entry.refs.push(refId);
    if (record.status === "started") entry.started = record; else entry.finished = record;
    byDecision.set(decisionId, entry);
  }
  return [...byDecision.entries()].map(([decisionId, { started, finished, refs }]) => {
    const input = object(started?.input);
    const state = object(input?.state);
    const context = object(state?.channelContext);
    const hierarchy = Array.isArray(context?.hierarchy) ? context.hierarchy.map(object) : [];
    const channel = hierarchy.at(-1);
    const messages = Array.isArray(context?.messages) ? context.messages.map(object).flatMap(message =>
      text(message?.body) ? [{ body: String(message!.body), ...(text(message!.sentAt) ? { sentAt: String(message!.sentAt) } : {}) }] : []) : [];
    const status = finished?.status === "succeeded" ? "succeeded" : finished?.status === "failed" ? "failed" : "pending";
    const failureCodeText = status === "failed" ? text(finished?.code) : undefined;
    const failureReasonText = status === "failed" ? text(finished?.reason) : undefined;
    return {
      decisionId, status, refs,
      at: text(started?.at) ?? text(finished?.at),
      ...(failureCodeText ? { failureCode: asOpaqueErrorCode(failureCodeText) } : {}),
      ...(failureReasonText ? { failureReason: asOpaqueFailureReason(failureReasonText) } : {}),
      summon: text(object(state?.summon)?.text),
      message: text(state?.message) ?? (typeof input?.state === "string" ? input.state : undefined),
      channel: text(channel?.name),
      context: messages,
      contextTruncated: context?.historyTruncated === true,
      questions: questionsOf(input, object(finished?.answers), text(finished?.model)),
    } satisfies JevReading;
  }).sort((left, right) => (Date.parse(left.at ?? "") || 0) - (Date.parse(right.at ?? "") || 0));
}

/** Jev reads one summon in steps (who runs it, then with what and where), each
 *  a call of its own over the same message. Consecutive calls about the same
 *  mention are one decision: its input once, then every answer in order. */
export function jevDecisions(readings: JevReading[]): JevReading[] {
  const decisions: JevReading[] = [];
  for (const reading of readings) {
    const previous = decisions.at(-1);
    if (previous && previous.summon === reading.summon && previous.message === reading.message && previous.status !== "failed") {
      decisions[decisions.length - 1] = { ...previous, status: reading.status,
        ...(reading.failureCode ? { failureCode: reading.failureCode } : {}),
        ...(reading.failureReason ? { failureReason: reading.failureReason } : {}),
        context: previous.context.length ? previous.context : reading.context,
        questions: [...previous.questions, ...reading.questions], refs: [...previous.refs, ...reading.refs] };
    } else decisions.push(reading);
  }
  return decisions;
}

/** How routing's joint choice of Agent and machine reads: a fit level, the room left, and why the first one won. */
const FIT_LEVELS = ["Unsuitable", "Capable", "Strong fit", "Asked for"];
export const fitLevel = (fit: number) => FIT_LEVELS[Math.max(0, Math.min(3, Math.round(fit * 3)))]!;
export const roomText = (headroom: number | undefined) => headroom === undefined ? "room unknown"
  : headroom <= 0 ? "overloaded" : `${Math.round(headroom * 100)}% room`;

/** One sentence on why the first-ranked environment won. */
export function placementReason(ranking: readonly LaunchPlacementCandidate[], compared: boolean): string {
  const [chosen] = ranking;
  if (!chosen) return "";
  // The machine's breaker: one that left the Hub's last command unanswered is tried after every other.
  const quiet = !chosen.machineUnansweredAt && ranking.find(item => item.machineUnansweredAt && item.fit >= chosen.fit);
  if (quiet) return `${quiet.machineName ?? "Its machine"} left the last command sent to it unanswered, so ${quiet.harness} there goes last`;
  // The breaker: an environment that just failed to start is tried after every other.
  const failed = !chosen.startupFailedAt && ranking.find(item => item.startupFailedAt && item.fit >= chosen.fit);
  if (failed) return `${failed.harness}${failed.machineName ? ` on ${failed.machineName}` : ""} failed to start in the last 30 minutes, so it goes last`;
  // The other breaker: an environment whose latest summons all ended without a reply.
  const silent = !chosen.unansweredAt && ranking.find(item => item.unansweredAt && item.fit >= chosen.fit);
  if (silent) return `${silent.harness}${silent.machineName ? ` on ${silent.machineName}` : ""} ended its last summons without a reply, so it goes last`;
  // Measured startup: a machine that takes longer to start the same harness lost on it.
  const laggard = chosen.startupLatencyMs !== undefined && ranking.find(item => item.harness === chosen.harness &&
    item.startupLatencyMs !== undefined && item.startupLatencyMs > chosen.startupLatencyMs! * 1.5);
  const seconds = (ms: number) => ms < 9_950 ? (ms / 1000).toFixed(1) : String(Math.round(ms / 1000));
  if (laggard) return `${laggard.machineName || "Another machine"} usually takes ${seconds(laggard.startupLatencyMs!)}s to start ${
    chosen.harness}; ${chosen.machineName || "this one"} takes ${seconds(chosen.startupLatencyMs!)}s`;
  // Decisions made before startup was weighed: a harness that fits as well but answers slower lost on it.
  const slower = chosen.responseLatencyMs !== undefined && ranking.find(item => item.harness !== chosen.harness &&
    item.fit >= chosen.fit && item.responseLatencyMs !== undefined && item.responseLatencyMs > chosen.responseLatencyMs! * 1.5);
  if (slower) return `${slower.harness} fits as well but usually takes ${Math.round(slower.responseLatencyMs! / 1000)}s to reply; ${
    chosen.harness} takes ${Math.round(chosen.responseLatencyMs! / 1000)}s`;
  if (chosen.network && ranking.some(item => item.networkQuality !== undefined &&
    item.networkQuality < (chosen.networkQuality ?? 0))) {
    return `Fit, available resources and measured HTTPS reliability/tail latency favour this machine`;
  }
  const fitter = ranking.filter(item => item.fit > chosen.fit + 0.05).sort((left, right) => right.fit - left.fit)[0];
  if (!compared) return `Most room for ${chosen.harness}: ${roomText(chosen.headroom)}`;
  if (fitter) return `${fitter.harness} fits better, but ${fitter.machineName || "its machine"} is ${
    fitter.headroom !== undefined && fitter.headroom > 0 ? `at ${roomText(fitter.headroom)}` : roomText(fitter.headroom)}`;
  const even = ranking.every(item => Math.abs(item.fit - chosen.fit) <= 0.05);
  const reason = even ? `All equally suited; most room here (${roomText(chosen.headroom)})`
    : `Best suited, with ${roomText(chosen.headroom)}`;
  // What the fit was read from: the Space's description of the Agent, or nothing but its name.
  if (chosen.described === undefined) return reason;
  return `${reason}. ${chosen.described ? "Its description was read"
    : `${chosen.harness} has no description here, so it was judged by name`}`;
}
