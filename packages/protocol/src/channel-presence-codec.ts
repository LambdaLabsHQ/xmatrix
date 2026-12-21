import { parseAgentRegistrationKey } from "./agent-registration.js";
import { agentInstanceMemberPresence } from "./channel-presence-selectors.js";
import type { SerializedAgentInstance } from "./authority-foundation.js";
import type { ChannelMemberPresence, SerializedChannel } from "./authority-runtime.js";
import { withRegistrationQuota } from "./llm-quota-helpers.js";
import { emptyChannelPresence, presenceInstanceId, reduceChannelPresence,
  type AgentInstancePresence, type ChannelPresence, type LiveChannel, type HumanPresence } from "./channel-presence.js";

/** Legacy wire compatibility ends here. Never infer Instance identity from a member key. */
export function decodeChannelSnapshot(channel: SerializedChannel | LiveChannel): LiveChannel {
  try {
    return decodePresence(channel);
  } catch {
    // A broken authoritative row cannot poison a directory page or trigger
    // another read of the same broken snapshot. Preserve metadata and prior
    // presentation (undefined is not an authoritative empty snapshot).
    console.error("[presence] invalid_authoritative_snapshot", channel.id);
    const { memberPresence: _members, ...metadata } = channel as SerializedChannel;
    return { ...metadata, presence: undefined };
  }
}

function decodePresence(channel: SerializedChannel | LiveChannel): LiveChannel {
  if ("presence" in channel && !Object.prototype.hasOwnProperty.call(channel, "memberPresence")) {
    if (channel.presence && (!(channel.presence.instances instanceof Map) || !(channel.presence.humans instanceof Map))) {
      throw new TypeError("Invalid internal Channel presence model");
    }
    return channel as LiveChannel;
  }
  const { memberPresence, presenceCoverage, ...metadata } = channel as SerializedChannel;
  if (memberPresence === undefined) return { ...metadata, presence: undefined };
  // Speaking only for Agents, the snapshot carries no people to read.
  const agentsOnly = presenceCoverage === "agents";
  let presence = emptyChannelPresence(channel.id);
  const humans = new Map<string, HumanPresence>();
  const entries = Object.entries(memberPresence);
  // A catalog member wins over an older prefixed alias of that exact Instance.
  const canonical = ([key, value]: [string, ChannelMemberPresence]) =>
    value.kind === "agent" && value.instances?.some(instance => instance.id === key) ? 1 : 0;
  entries.sort((left, right) => canonical(right) - canonical(left));
  let aliases = 0;
  let invalidHumans = 0;
  for (const [member, value] of entries) {
    if (value.kind === "user") {
      if (agentsOnly) continue;
      if (!member.startsWith("user:")) { invalidHumans++; continue; }
      const { instances: devices = [], kind: _kind, activity: _activity, files: _files, intent: _intent,
        runtimeState: _runtimeState, goal: _goal, usage: _usage, ...human } = value;
      humans.set(member, { ...human, devices: devices.map(device => ({ id: device.id,
        label: device.label, status: device.status, hostName: device.hostName, platform: (device as SerializedAgentInstance & { platform?: string }).platform,
        connectedAt: device.connectedAt, lastSeenAt: device.lastSeenAt })) });
      continue;
    }
    if (!Array.isArray(value.instances ?? [])) throw new TypeError("Invalid Channel Instance collection");
    for (const instance of value.instances ?? []) {
      const id = presenceInstanceId(instance.id);
      if (presence.instances.has(id)) { aliases++; continue; }
      // Aggregate Run activity, intent, files and clocks never fan out to siblings.
      const usage = value.usage?.quotaSource === "provider_api" || value.usage?.quotaState
        ? withRegistrationQuota(instance.usage, value.usage) : instance.usage;
      const entry: AgentInstancePresence = { ...instance, id, channelId: channel.id,
        agentName: value.label || instance.label || "Agent", registration: parseAgentRegistrationKey(value.registration),
        email: value.email, ...(usage ? { usage } : {}) };
      presence = reduceChannelPresence(presence, { type: "upsert", source: "snapshot", instance: entry });
    }
  }
  if (aliases || invalidHumans) console.warn("[presence] legacy_wire_aliases", channel.id, { aliases, invalidHumans });
  if (agentsOnly) return { ...metadata, presence: { ...presence, humansCovered: false } };
  presence = reduceChannelPresence(presence, { type: "humans", humans });
  return { ...metadata, presence };
}

/**
 * A Channel's Agents as a lifecycle push carries them (`presenceCoverage:
 * "agents"`): the people stay as the reader holds them. Undefined when the
 * push carries none, as an older Hub's does, or carries a malformed one.
 */
export function decodeChannelAgentPresence(channelId: string, memberPresence: unknown): ChannelPresence | undefined {
  if (!memberPresence || typeof memberPresence !== "object" || Array.isArray(memberPresence)) return undefined;
  return decodeChannelSnapshot({ id: channelId, memberPresence: memberPresence as Record<string, ChannelMemberPresence>,
    presenceCoverage: "agents" } as SerializedChannel).presence;
}

/** Encode only at an external boundary: one legacy member for each Instance. */
export function encodeChannelSnapshot(channel: LiveChannel): SerializedChannel {
  const { presence, ...metadata } = channel;
  if (presence === undefined) return metadata;
  return {
    ...metadata,
    memberPresence: encodeChannelPresence(presence),
    ...(presence.humansCovered === false ? { presenceCoverage: "agents" as const } : {}),
  };
}

export function encodeChannelPresence(presence: ChannelPresence): Record<string, ChannelMemberPresence> {
  const members: Record<string, ChannelMemberPresence> = {};
  for (const [id, human] of presence.humansCovered === false ? [] : presence.humans) {
    const { devices, ...value } = human;
    members[id] = { ...value, kind: "user", instances: devices.map(device => ({ ...device })) };
  }
  for (const instance of presence.instances.values()) {
    members[instance.id] = agentInstanceMemberPresence(instance);
  }
  return members;
}

export function decodeChannelCatalogPage(page: import("./authority-runtime.js").ChannelCatalogPage): import("./channel-presence.js").ChannelSnapshotCatalogPage {
  return { ...page, rows: page.rows.map(row => ({ ...row, channel: decodeChannelSnapshot(row.channel) })) };
}
export function decodeChannelCatalogResolve(result: import("./authority-runtime.js").ChannelCatalogResolveResult): import("./channel-presence.js").ChannelSnapshotCatalogResolveResult {
  return { ...result, channels: result.channels.map(decodeChannelSnapshot) };
}
