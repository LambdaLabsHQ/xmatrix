import { hasControlCharacter } from "./field-validation.js";

/** One finished turn as its Run wrapper timed it. Durations and counts only:
 * never message text, tool input or model output. */
export interface MachineTurnTiming {
  /** When the prompt was handed to the harness, Unix ms on the Machine's clock. */
  startedAtMillis: number;
  /** From there to the end of the turn. */
  turnMs: number;
  /** From there to the first model output of the turn. */
  firstOutputMs?: number;
  /** Time inside tool calls, overlapping calls counted once. */
  toolMs?: number;
  /** The harness's own measure of time spent in model requests, where it reports one. */
  apiMs?: number;
  modelRequests?: number;
  outputTokens?: number;
  model?: string;
  effort?: string;
}

const MACHINE_TURN_TIMING_MAX_MS = 86_400_000;

const whole = (value: unknown, least: number, most: number): value is number =>
  Number.isSafeInteger(value) && Number(value) >= least && Number(value) <= most;
const name = (value: unknown, most: number): value is string => typeof value === "string" && value.length > 0 &&
  value.length <= most && value.trim() === value && !hasControlCharacter(value);

/** A reported timing, or nothing when any field is out of range: a wrapper's
 * report is an observation, never trusted for who or where it ran. */
export function parseMachineTurnTiming(value: unknown): MachineTurnTiming | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const input = value as Record<string, unknown>;
  if (!whole(input.startedAtMillis, 1, 8_640_000_000_000_000) || !whole(input.turnMs, 0, MACHINE_TURN_TIMING_MAX_MS) ||
    input.firstOutputMs !== undefined && !whole(input.firstOutputMs, 0, input.turnMs) ||
    input.toolMs !== undefined && !whole(input.toolMs, 0, input.turnMs) ||
    input.apiMs !== undefined && !whole(input.apiMs, 0, MACHINE_TURN_TIMING_MAX_MS) ||
    input.modelRequests !== undefined && !whole(input.modelRequests, 1, 100_000) ||
    input.outputTokens !== undefined && !whole(input.outputTokens, 0, 1_000_000_000) ||
    input.model !== undefined && !name(input.model, 200) || input.effort !== undefined && !name(input.effort, 40)) return undefined;
  return { startedAtMillis: input.startedAtMillis, turnMs: input.turnMs,
    ...(input.firstOutputMs !== undefined ? { firstOutputMs: input.firstOutputMs as number } : {}),
    ...(input.toolMs !== undefined ? { toolMs: input.toolMs as number } : {}),
    ...(input.apiMs !== undefined ? { apiMs: input.apiMs as number } : {}),
    ...(input.modelRequests !== undefined ? { modelRequests: input.modelRequests as number } : {}),
    ...(input.outputTokens !== undefined ? { outputTokens: input.outputTokens as number } : {}),
    ...(input.model !== undefined ? { model: input.model as string } : {}),
    ...(input.effort !== undefined ? { effort: input.effort as string } : {}) };
}
