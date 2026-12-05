/**
 * Declarative Channel target address (`name:ordinal`) for a live Instance card.
 *
 * Scoped control authorities do not host live `agent_list` inventory. The work-dock card
 * already carries the Channel address (`label` + `channelInstanceId`), so declarative
 * collaborator controls resolve `name:ordinal` directly without constructing any
 * retired imperative chat suffix.
 */

export function agentInstanceTargetAddress(
  agent: { name?: string } | undefined,
  instance: { label?: string; channelInstanceId?: string },
  fallbackName?: string,
): string | null {
  const ordinal = instance.channelInstanceId?.trim();
  if (!ordinal || !/^[1-9]\d*$/.test(ordinal)) return null;
  const name = channelTargetMentionName(agent?.name, fallbackName, instance.label, ordinal);
  if (!name) return null;
  return `${name}:${ordinal}`;
}

function channelTargetMentionName(
  agentName: string | undefined,
  fallbackName: string | undefined,
  instanceLabel: string | undefined,
  ordinal: string,
): string | null {
  for (const candidate of [
    mentionNameFromInstanceLabel(instanceLabel, ordinal),
    agentName,
    fallbackName,
  ]) {
    const name = (candidate || "").trim().replace(/^[@＠]/, "");
    if (!name || name.toLowerCase() === "xmatrix" || name.includes(":")) continue;
    return name;
  }
  return null;
}

function mentionNameFromInstanceLabel(
  label: string | undefined,
  ordinal: string,
): string | null {
  const trimmed = (label || "").trim().replace(/^[@＠]/, "");
  const suffix = `:${ordinal}`;
  if (trimmed.length <= suffix.length) return null;
  if (!trimmed.toLowerCase().endsWith(suffix.toLowerCase())) return null;
  const name = trimmed.slice(0, -suffix.length).trim();
  return name || null;
}
