import {
  isSubstantiveChannelEdit as mbtIsSubstantiveChannelEdit,
  selectLightweightTextTaskOptions as mbtSelectLightweightTextTaskOptions,
} from "#mbt/runtime_policies";
import {
  channelAboutNameDecision,
  channelAboutTriggerDelayMs as coreChannelAboutTriggerDelayMs,
  type ChannelAboutTriggerKind,
} from "@xmatrix/core-mbt";
import { routingModelOptionNamed, type HarnessParameter, type RoutingModelOption } from "@xmatrix/protocol";

/** Max wait cap during continuous rapid editing so active threads still refresh periodically. */
export const ACTIVE_EDIT_MAX_WAIT_MS = 180_000;
/** Deferral when a scheduled refresh wakes while an earlier About task is already in flight. */
export const IN_FLIGHT_DEFER_MS = 15_000;

export type ChannelAboutTriggerEvent = { kind: ChannelAboutTriggerKind };

/** Debounce delay for each semantic Channel About trigger event (backed by formally verified MoonBit core). */
export function channelAboutTriggerDelayMs(event: ChannelAboutTriggerEvent): number {
  return coreChannelAboutTriggerDelayMs(event.kind);
}

/**
 * Whether an in-place edit changed the block enough to warrant scheduling an About refresh.
 */
export function isSubstantiveChannelEdit(input: {
  previousBody: string;
  nextBody: string;
  sequence?: number;
}): boolean {
  return mbtIsSubstantiveChannelEdit(
    input.previousBody,
    input.nextBody,
    input.sequence !== undefined,
    input.sequence ?? 0,
  );
}

/**
 * Automatic title naming & evolution policy.
 */
export function shouldGenerateChannelName(
  metadata: Record<string, unknown> | undefined,
  options: { forceName?: boolean; throughSequence: number },
): { generateName: boolean; preserveExistingName: boolean; settleAfterWrite: boolean } {
  return channelAboutNameDecision({
    autoName: metadata?.autoName === true,
    autoNameSettled: metadata?.autoNameSettled === true,
    forceName: options.forceName === true,
    throughSequence: options.throughSequence,
  });
}

export interface TextTaskModelCandidate {
  models: readonly string[];
  modelCatalog?: readonly RoutingModelOption[];
  parameters?: readonly HarnessParameter[];
  parameterModel?: string;
}

/**
 * Selects a lightweight model and lowest reasoning effort strictly from the
 * candidate's authoritatively observed runtime catalog and parameters.
 */
export function selectLightweightTextTaskOptions(
  candidate: TextTaskModelCandidate,
): { model?: string; effort?: string } {
  const catalog = (candidate.modelCatalog ?? []).map((option) => ({
    model: option.model,
    names: option.names ? [...option.names] : [],
    description: option.description,
    efforts: option.efforts.map((entry) => entry.value),
    isDefault: option.isDefault === true,
    allowed:
      candidate.models.length === 0 ||
      candidate.models.some((allowed) => routingModelOptionNamed(option, allowed)),
  }));
  const parameters = (candidate.parameters ?? []).map((param) => ({
    id: param.id,
    category: param.category,
    options: [...param.options],
  }));
  const res = mbtSelectLightweightTextTaskOptions(catalog, parameters, candidate.parameterModel);
  return {
    ...(res.model !== undefined ? { model: res.model } : {}),
    ...(res.effort !== undefined ? { effort: res.effort } : {}),
  };
}
