/* Which of a live instance's tags can be changed from the tag itself.
 *
 * Nothing here knows that "model" and "effort" are the editable ones. A tag is
 * editable when the instance advertises a typed command whose argument comes
 * from a catalog the instance also reports — `argumentSource` is the protocol's
 * own statement of "this command picks from that list", and that is the whole
 * rule. Clicking the tag prefills the visible command (`@agent:1 /model `) into
 * the composer draft so the reader chooses via existing completion and sends
 * explicitly with Enter — never a hidden mini-form.
 *
 * Kept apart from the component so a test can run it rather than read it.
 */

import {
  agentModelLabel,
  channelPresenceInstances,
  collaboratorFactsFromInstances,
  formatCollaboratorDeclaration,
  type CollaboratorMachineInfo,
  type LiveChannel,
  type SerializedAgentInstance,
} from "@xmatrix/protocol";

import { advertisedInstanceCommands, instanceEffortOptions } from "./mention-complete";

export interface AgentInstanceTagOption {
  /** Value the command carries, exactly as the runtime named it. */
  value: string;
  label: string;
  description?: string;
}

export interface AgentInstanceTagEdit {
  /** Status chip id this editor drives, e.g. `model`. */
  chipId: string;
  /** Command token including the leading slash, e.g. `/model`. */
  token: string;
  label: string;
  /** Value live on the instance right now, when it reported one. */
  current?: string;
  options: AgentInstanceTagOption[];
}

/** Catalogs a live instance can offer, keyed by the command's argument source. */
function tagOptions(
  instance: SerializedAgentInstance,
  argumentSource: "agent-models" | "agent-efforts",
): { chipId: string; current?: string; options: AgentInstanceTagOption[] } {
  if (argumentSource === "agent-models") {
    return {
      chipId: "model",
      current: instance.model?.trim() || undefined,
      options: (instance.models || []).flatMap((model) => {
        const value = model.model?.trim();
        if (!value || model.hidden) return [];
        return [{
          value,
          label: model.displayName?.trim() || value,
          ...(model.description?.trim() ? { description: model.description.trim() } : {}),
        }];
      }),
    };
  }
  return {
    chipId: "effort",
    current: instance.effort?.trim() || undefined,
    options: instanceEffortOptions(instance).map((option) => ({
      value: option.effort,
      label: option.effort,
      ...(option.description ? { description: option.description } : {}),
    })),
  };
}

export function agentInstanceTagEdits(
  instance: SerializedAgentInstance,
): AgentInstanceTagEdit[] {
  const edits: AgentInstanceTagEdit[] = [];
  const seen = new Set<string>();
  for (const command of advertisedInstanceCommands(instance)) {
    if (command.mode !== "typed" || !command.argumentSource) continue;
    const { chipId, current, options } = tagOptions(instance, command.argumentSource);
    /* An editor with nothing to choose from is a control that cannot be used.
       The tag still renders — it is reporting live state either way. */
    if (options.length === 0 || seen.has(chipId)) continue;
    seen.add(chipId);
    edits.push({
      chipId,
      token: command.token,
      label: command.label || chipId,
      ...(current ? { current } : {}),
      options,
    });
  }
  return edits;
}

/**
 * Visible command prefix prefilled into the channel composer draft when a
 * reader clicks an editable tag (`@agent:1 /model ` or `@agent:1 /effort `).
 * The trailing space opens existing completion immediately; the reader still
 * chooses and presses Enter to send.
 */
export function agentInstanceTagPrefillCommand(
  mention: string,
  edit: Pick<AgentInstanceTagEdit, "token">,
): string | undefined {
  const target = mention.trim().replace(/^@+/u, "");
  const token = edit.token.trim();
  if (!target || !token) return undefined;
  return `@${target} ${token} `;
}

/**
 * Builds the declarative collaborator declaration text that updates a single
 * live instance's `model` or `effort` attribute in place — reconciled via
 * `POST /api/channels/:channelId/collaborators/reconcile` (which updates the
 * live instance AND rewrites its birthplace expression in the document, with
 * zero imperative `/model` or `/effort` chat commands).
 */
export function buildCollaboratorAttributeUpdateDeclaration(input: {
  channel: LiveChannel;
  instance: Pick<SerializedAgentInstance, "id" | "channelInstanceId">;
  chipId: "model" | "effort";
  value: string;
  machines?: readonly CollaboratorMachineInfo[];
}): string | null {
  const nextValue = input.value.trim();
  if (!nextValue) return null;
  const currentFacts = collaboratorFactsFromInstances(
    channelPresenceInstances(input.channel.presence),
    input.machines,
  );
  const rawOrdinal = input.instance.channelInstanceId?.trim();
  const ordinal = rawOrdinal && /^[1-9]\d*$/u.test(rawOrdinal) ? Number(rawOrdinal) : undefined;
  let matched = false;
  const nextFacts = currentFacts.map((fact) => {
    const isTarget =
      (fact.instanceId && fact.instanceId === input.instance.id) ||
      (ordinal !== undefined && fact.ordinal === ordinal);
    if (!isTarget) return fact;
    matched = true;
    return {
      ...fact,
      [input.chipId]: nextValue,
    };
  });
  if (!matched) return null;
  return formatCollaboratorDeclaration(nextFacts);
}

/**
 * Queued next-turn target value for a tag (`pendingModel` / `pendingEffort`),
 * read directly from `SerializedAgentInstance` presentation. Returns undefined
 * when nothing is queued or the queued value already matches the live value.
 */
export function agentInstancePendingTagValue(
  instance: SerializedAgentInstance,
  chipId: string,
): { raw: string; label: string } | undefined {
  const id = chipId.toLowerCase();
  if (id === "model") {
    const pending = instance.pendingModel?.trim();
    if (!pending) return undefined;
    const current = instance.model?.trim();
    if (current && current.toLowerCase() === pending.toLowerCase()) return undefined;
    return { raw: pending, label: agentModelLabel(pending, instance.models) };
  }
  if (id === "effort") {
    const pending = instance.pendingEffort?.trim();
    if (!pending) return undefined;
    const current = instance.effort?.trim();
    if (current && current.toLowerCase() === pending.toLowerCase()) return undefined;
    return { raw: pending, label: pending };
  }
  return undefined;
}

/**
 * Compact `current → queued` label shown on the right-rail Agent row while a
 * busy instance has a `pendingModel` queued for its next turn boundary.
 */
export function agentInstancePendingModelSummary(
  instance: SerializedAgentInstance,
): { current?: string; pending: string; label: string } | undefined {
  const next = agentInstancePendingTagValue(instance, "model");
  if (!next) return undefined;
  const existingModelChip = instance.statusChips?.find((chip) => chip.id?.toLowerCase() === "model")?.value;
  const current = instance.model?.trim()
    ? agentModelLabel(instance.model.trim(), instance.models, existingModelChip)
    : existingModelChip?.trim() || undefined;
  return {
    ...(current ? { current } : {}),
    pending: next.label,
    label: current ? `${current} → ${next.label}` : `→ ${next.label}`,
  };
}
