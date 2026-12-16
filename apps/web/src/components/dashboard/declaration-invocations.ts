import {
  formatAutoLaunchMention,
  parseLaunchConditions,
  parseNaturalInstanceId,
  parsePresentedRoutingDecision,
  type AutoLaunchMention,
  type SerializedAgentContinuation,
  type SerializedAgentLaunch,
} from "@xmatrix/protocol";
import { launchMachineLabel } from "./jev-filled-tags";

/** A control on an existing declaration uses its Instance address. A written
 * :reborn command has a span of its own, even in a message with other summons. */
export function isDeclarationReborn(record: SerializedAgentContinuation): boolean {
  return record.kind === "reborn" && record.sourceInstanceId === record.targetInstanceId
    && !record.sourceMention.toLowerCase().endsWith(":reborn");
}

/** Match the author's spans to their original launches first. An in-place
 * handoff has no new written span, so it can only follow its own predecessor.
 * All records here are the bounded invocation query for one source block. */
export function declarationInvocations(
  launches: readonly SerializedAgentLaunch[],
  continuations: readonly SerializedAgentContinuation[],
) {
  const roots = launches.filter(launch => !launch.handoffSourceInstanceId);
  const written = continuations.filter(record => !isDeclarationReborn(record));
  const byInstance = new Map(roots.map(launch => [launch.instanceId, { root: launch, launch }]));
  const current = new Map<string, { launch: SerializedAgentLaunch; record?: SerializedAgentContinuation }>();
  const replacements = [
    ...launches.filter(launch => launch.handoffSourceInstanceId && !launch.sourceMention),
    ...continuations.filter(isDeclarationReborn),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const item of replacements) {
    const sourceId = "launchId" in item ? item.handoffSourceInstanceId : item.sourceInstanceId;
    const source = sourceId && byInstance.get(sourceId);
    if (!source || source.root.channelId !== item.channelId || source.root.sourceMessageId !== item.sourceMessageId) continue;
    const { root, launch } = source;
    if ("launchId" in item) {
      byInstance.set(item.instanceId, { root, launch: item });
      current.set(root.launchId, { launch: item });
    } else {
      current.set(root.launchId, { launch, record: item });
    }
  }
  return { roots, written, current };
}

/** The visible expression follows the new Run. Its source offsets and the
 * text used for editing, deleting and copying stay on the original segment. */
export function successorMention(original: AutoLaunchMention, launch: SerializedAgentLaunch,
  record?: SerializedAgentContinuation): AutoLaunchMention {
  const name = record?.targetName || launch.targetName || launch.targetHarness || "agent";
  const ordinal = parseNaturalInstanceId(launch.instanceId)?.channelInstanceId;
  const head = `@${name}${ordinal ? `:${ordinal}` : ""}`;
  const decision = parsePresentedRoutingDecision(launch.routingDecision);
  const selected = decision?.parameters?.selections;
  const { harness: _harness, ...retained } = launch.handoffSourceInstanceId ? {} : original.tags;
  const tags = {
    ...retained,
    machine: launchMachineLabel(decision) ?? retained.machine,
    model: record?.targetModel ?? selected?.model ?? retained.model,
    effort: selected?.effort ?? retained.effort,
    repo: selected?.repo ?? retained.repo,
  };
  const text = head + formatAutoLaunchMention(tags).slice("@auto".length);
  const parsed = parseLaunchConditions(text, head.length);
  return { ...parsed, start: 0, text, tags: { ...parsed.tags, harness: launch.targetHarness ?? name } };
}
