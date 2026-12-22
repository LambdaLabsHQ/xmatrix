import { memberReadCursorAdvance, mentionReadState } from "@xmatrix/core-mbt";
import {
  addressesInstance,
  agentPresetForLauncher,
  channelInstanceAddress,
  channelPresenceInstances,
  encodeMbtSentinelJson,
  existingInstanceMentionScanner,
  HANDOFF_INSTANCE_MENTION_AT_CARET_RE,
  isAutoHandoffSuccessor,
  isChannelResidentInstance,
  isOperationalMentionSpan,
  MENTION_BROADCAST_NAMES,
  mentionAddressTokens,
  operationalMentionContext,
  parseAgentControlInvocations,
  parseAgentGoalInvocations,
  parseAgentInterruptInvocation,
  parseAgentStopInvocation,
  parseAutoLaunchMentions,
  parseBoundCollaboratorDeclarations,
  parseHandoffInstanceMentions,
  parseHarnessCapabilityMentions,
  parseRebornInstanceMentions,
  scanMentionAddresses,
  unshieldLoneSurrogatesInValue,
  type ChannelMentionReadState,
  type ChannelMentionReadStatus,
  type ChannelSnapshot,
  type CommandResultInterrupt,
  type FaceOf,
  type LiveChannel,
  type SerializedAgentLaunch,
} from "@xmatrix/protocol";
import {
  mentionAgentSubjectId,
  mentionChipLabel as mbtMentionChipLabel,
  mentionDirectoryPartitionJson,
  mentionExtractWrittenLaunchToken,
  mentionHasOrdinalSuffix,
  mentionMergeInvocationTargetsJson,
  mentionPlanComposerSpansJson,
  mentionSplitSegmentsPlanJson,
  mentionStatusSubjectId as mbtMentionStatusSubjectId,
} from "#mbt/ui_models";
import type { MentionCandidate, MentionInstanceTargetScope } from "./mention-complete";
import {
  buildMentionDirectory,
  createMentionAddressResolver,
  type MentionDirectory,
  type MentionDirectoryEntry,
} from "./mention-directory";
import { addressedAgentFace, launchFace } from "./mention-invocation-state";

export type MentionReadTarget = {
  subjectId: string;
  kind: "user" | "agent";
  label: string;
  face: FaceOf;
  unresolved?: boolean;
};

export type MentionSegment =
  | { kind: "text"; text: string }
  | { kind: "mention"; text: string; token: string; target: MentionReadTarget };

export function mentionChipLabel(text: string, targetLabel: string, token?: string): string {
  return mbtMentionChipLabel(text, targetLabel, token);
}

export type MentionReadIndex = {
  tokens: string[];
  byToken: Map<string, MentionReadTarget>;
};

export function buildMentionReadIndex(
  candidates: readonly MentionCandidate[],
  presence?: LiveChannel["presence"],
): MentionReadIndex {
  const broadcast = new Set<string>(MENTION_BROADCAST_NAMES);
  const entries: MentionDirectoryEntry<MentionReadTarget>[] = [];
  for (const candidate of candidates) {
    const target = mentionReadTarget(candidate);
    if (!target) continue;
    const tokens = mentionTokensFor(candidate).filter((token) => !broadcast.has(token));
    if (tokens.length === 0) continue;
    entries.push({ name: tokens[0]!, aliases: tokens.slice(1), target });
  }
  for (const instance of channelPresenceInstances(presence)) {
    const { id, agentName, channelInstanceId, registration } = instance;
    const address = channelInstanceAddress(instance);
    const ordinal = String(address.ordinal ?? "").trim();
    if (!/^[1-9]\d*$/u.test(ordinal)) continue;
    const names = [...address.names]
      .map((name) => name?.trim() ?? "")
      .filter((name) => Boolean(name) && !broadcast.has(name.toLowerCase()));
    if (names.length === 0) continue;
    entries.push({
      name: names[0]!,
      aliases: names.slice(1),
      ordinal,
      instanceOnly: true,
      target: {
        subjectId: mentionAgentSubjectId(id),
        kind: "agent",
        label: `${agentName}:${channelInstanceId}`,
        face: addressedAgentFace({ name: agentName, instanceId: id, harness: registration.harness }),
      },
    });
  }
  const directory = buildMentionDirectory(entries, (target) => target.subjectId);
  const byToken = new Map<string, MentionReadTarget>();
  for (const [token, target] of directory.byName) {
    if (!broadcast.has(token)) byToken.set(token, target);
  }
  for (const [instKey, target] of directory.byInstance) {
    if (!broadcast.has(instKey)) byToken.set(instKey, target);
  }
  const ambiguous = new Set<string>(MENTION_BROADCAST_NAMES);
  for (const [name, count] of directory.nameCounts) {
    if (count > 1) ambiguous.add(name);
  }
  return { tokens: mentionAddressTokens([...byToken.keys(), ...ambiguous]), byToken };
}

function directoryFromMentionReadIndex(index: MentionReadIndex): MentionDirectory<MentionReadTarget> {
  const part = JSON.parse(
    mentionDirectoryPartitionJson(
      [...index.byToken.keys()],
      index.tokens,
      [...MENTION_BROADCAST_NAMES],
    ),
  ) as { instanceKeys: string[]; nameKeys: string[]; ambiguousNames: string[] };
  const byInstance = new Map<string, MentionReadTarget>();
  const byName = new Map<string, MentionReadTarget>();
  const nameCounts = new Map<string, number>();
  for (const key of part.instanceKeys) byInstance.set(key, index.byToken.get(key)!);
  for (const key of part.nameKeys) {
    byName.set(key, index.byToken.get(key)!);
    nameCounts.set(key, 1);
  }
  for (const key of part.ambiguousNames) {
    nameCounts.set(key, Math.max(nameCounts.get(key) ?? 0, 2));
  }
  return { byInstance, byName, nameCounts };
}

function mentionTokensFor(candidate: MentionCandidate): string[] {
  if (candidate.kind === "user") {
    return mentionAddressTokens([candidate.name, candidate.handle].filter(Boolean) as string[]);
  }
  return mentionAddressTokens([candidate.id, candidate.mention, candidate.name].filter(Boolean) as string[]);
}

function mentionReadTarget(candidate: MentionCandidate): MentionReadTarget | undefined {
  const label = candidate.name?.trim();
  if (!label) return undefined;
  if (candidate.kind === "user") {
    const subjectId = candidate.id.startsWith("user:") ? candidate.id : `user:${candidate.id}`;
    return {
      subjectId,
      kind: "user",
      label,
      face: candidate.face ?? { kind: "user", id: subjectId.slice("user:".length), name: label },
    };
  }
  if (candidate.kind !== "agent" || !candidate.id) return undefined;
  return {
    subjectId: mentionAgentSubjectId(candidate.id),
    kind: "agent",
    label,
    face: candidate.face ?? { kind: "agent", name: label },
  };
}

export function splitMentionSegments(
  text: string,
  index: MentionReadIndex | null,
): MentionSegment[] {
  if (!text || !index || index.tokens.length === 0) {
    return text ? [{ kind: "text", text }] : [];
  }
  const matches = scanMentionAddresses(text, index.tokens);
  const plan = JSON.parse(
    mentionSplitSegmentsPlanJson(
      text.length,
      encodeMbtSentinelJson(
        matches.map((m) => ({ start: m.start, end: m.end, valid: index.byToken.has(m.token) })),
      ),
    ),
  ) as Array<
    | { kind: "text"; start: number; end: number }
    | { kind: "mention"; start: number; end: number; matchIndex: number }
  >;
  return plan.map((seg) => {
    if (seg.kind === "text") return { kind: "text", text: text.slice(seg.start, seg.end) };
    const m = matches[seg.matchIndex]!;
    return {
      kind: "mention",
      text: text.slice(seg.start, seg.end),
      token: m.token,
      target: index.byToken.get(m.token)!,
    };
  });
}

export type MentionReadResolution = {
  state: ChannelMentionReadState;
  readAt?: string;
};

export function mentionReadResolution(input: {
  target: MentionReadTarget;
  messageSequence?: number;
  memberReadSequences?: Record<string, number>;
  serverStatuses?: readonly ChannelMentionReadStatus[];
}): MentionReadResolution {
  const server = input.serverStatuses?.find(
    (status) => mbtMentionStatusSubjectId(status.targetId, status.targetKind) === input.target.subjectId,
  );
  const state = mentionReadState({
    unresolved: Boolean(input.target.unresolved),
    serverState: server?.status,
    messageSequence: input.messageSequence,
    hasMemberMap: Boolean(input.memberReadSequences),
    memberSequence: input.memberReadSequences?.[input.target.subjectId],
  });
  return {
    state,
    ...(server && server.status !== "unknown" && !input.target.unresolved && server.readAt
      ? { readAt: server.readAt }
      : {}),
  };
}

export function machineOfflineMentionSubjects(
  channel: Pick<LiveChannel, "presence"> | null | undefined,
): ReadonlySet<string> {
  const subjects = new Set<string>();
  for (const instance of channelPresenceInstances(channel?.presence)) {
    if (
      isChannelResidentInstance(instance)
      && instance.status === "offline"
      && instance.offlineReason === "machine_offline"
    ) {
      const subject = mentionAgentSubjectId(instance.id);
      subjects.add(`${subject}:${instance.id}`);
      subjects.add(subject);
    }
  }
  return subjects;
}

export function withMemberReadSequence(
  channel: ChannelSnapshot,
  subjectId: string,
  readSequence: number,
): ChannelSnapshot {
  if (!subjectId || !Number.isSafeInteger(readSequence) || readSequence <= 0) return channel;
  const current = channel.memberReadSequences?.[subjectId];
  const next = memberReadCursorAdvance(current, readSequence);
  if (current !== undefined && next === current) return channel;
  return {
    ...channel,
    memberReadSequences: { ...channel.memberReadSequences, [subjectId]: next },
  };
}

export function applyMemberReadEvent(
  channels: ChannelSnapshot[],
  event: { channelId?: string; metadata?: Record<string, unknown> },
): ChannelSnapshot[] {
  const channelId = typeof event.channelId === "string" ? event.channelId : "";
  const subjectId = typeof event.metadata?.subjectId === "string" ? event.metadata.subjectId : "";
  const readSequence = Number(event.metadata?.readSequence);
  if (!channelId || !subjectId) return channels;
  return channels.map((channel) =>
    channel.id === channelId ? withMemberReadSequence(channel, subjectId, readSequence) : channel,
  );
}

export function withInvocationMentionTargets(
  index: MentionReadIndex,
  launches: readonly SerializedAgentLaunch[],
): MentionReadIndex {
  if (launches.length === 0) return index;
  const entries: Array<{ launchIndex: number; profile: string; tokens: string[] }> = [];
  for (let i = 0; i < launches.length; i += 1) {
    const launch = launches[i]!;
    if (!launch.targetName) continue;
    const writtenToken = mentionExtractWrittenLaunchToken(launch.sourceMention, launch.instanceId);
    if (writtenToken === "agent") continue;
    entries.push({
      launchIndex: i,
      profile: launch.instanceId,
      tokens: mentionAddressTokens([launch.targetName, ...(writtenToken ? [writtenToken] : [])]),
    });
  }
  const merged = unshieldLoneSurrogatesInValue(
    JSON.parse(
      mentionMergeInvocationTargetsJson(encodeMbtSentinelJson({ entries })),
    ) as { conflicts: string[]; bound: Array<{ token: string; launchIndex: number }> },
  );
  const byToken = new Map(index.byToken);
  const ambiguous = new Set(index.tokens.filter((token) => !byToken.has(token)));
  for (const token of merged.conflicts) {
    byToken.delete(token);
    ambiguous.add(token);
  }
  for (const { token, launchIndex } of merged.bound) {
    const launch = launches[launchIndex]!;
    const label = launch.targetName!;
    ambiguous.delete(token);
    byToken.set(token, {
      subjectId: launch.instanceId,
      kind: "agent",
      label,
      face: launchFace(launch, label),
    });
  }
  return { byToken, tokens: mentionAddressTokens([...byToken.keys(), ...ambiguous]) };
}

export function withWrittenInvocationTargets(
  index: MentionReadIndex,
  text: string,
): MentionReadIndex {
  if (!/[@＠]/u.test(text)) return index;
  const byToken = new Map(index.byToken);
  const ambiguous = new Set(index.tokens.filter((token) => !byToken.has(token)));
  const resolve = createMentionAddressResolver(directoryFromMentionReadIndex(index));
  for (const [, address] of text.matchAll(existingInstanceMentionScanner())) {
    const token = address!.toLowerCase();
    const colon = token.lastIndexOf(":");
    const name = token.slice(0, colon);
    const ordinal = token.slice(colon + 1);
    const resolved = resolve({
      name,
      ordinal,
      isOperational: true,
      createBareCapabilityTarget: () => ({
        subjectId: `written:${token}`,
        kind: "agent",
        label: address!,
        face: addressedAgentFace({ name, address: `@${address}` }),
        unresolved: true,
      }),
    });
    if (resolved.kind !== "unresolved_capability" || !resolved.target || byToken.get(name)?.kind !== "agent") {
      continue;
    }
    byToken.set(token, resolved.target);
  }
  for (const shout of parseHarnessCapabilityMentions(text)) {
    const token = shout.text.replace(/^[@＠]/u, "").trim().toLowerCase();
    if (!token || MENTION_BROADCAST_NAMES.includes(token)) continue;
    const resolved = resolve({
      name: token,
      isOperational: true,
      isBareCapability: true,
      createBareCapabilityTarget: () => ({
        subjectId: `written:${token}`,
        kind: "agent",
        label: token,
        face: addressedAgentFace({ name: token, address: shout.text }),
        unresolved: true,
      }),
    });
    if (resolved.kind !== "unresolved_capability" || !resolved.target) continue;
    byToken.set(token, resolved.target);
    ambiguous.delete(token);
  }
  return { byToken, tokens: mentionAddressTokens([...byToken.keys(), ...ambiguous]) };
}

export type BusyMentionInstance = {
  id: string;
  agentName: string;
  channelInstanceId?: string;
};

export function busyMentionInstances(
  channel: Pick<LiveChannel, "presence"> | null | undefined,
  instanceTargetScope: MentionInstanceTargetScope = "channel",
): BusyMentionInstance[] {
  if (instanceTargetScope === "none") return [];
  return channelPresenceInstances(channel?.presence)
    .filter((instance) => instance.status === "busy")
    .map((instance) => ({
      id: instance.id,
      agentName: instance.agentName,
      ...(instance.channelInstanceId ? { channelInstanceId: instance.channelInstanceId } : {}),
    }));
}

export function mentionInterruptMatches(
  text: string,
  target: Pick<MentionReadTarget, "subjectId" | "kind" | "unresolved">,
  interrupts: readonly CommandResultInterrupt[] | undefined,
): CommandResultInterrupt[] {
  if (!interrupts?.length || target.kind !== "agent") return [];
  const hasOrdinal = mentionHasOrdinalSuffix(text);
  return interrupts.filter((entry) => {
    if (addressesInstance(text, { names: [entry.agentName, entry.instanceId], ordinal: entry.channelInstanceId })) {
      return true;
    }
    if (hasOrdinal || target.unresolved) return false;
    return target.subjectId === entry.instanceId || target.subjectId === `agent:${entry.instanceId}`;
  });
}

export type ComposerMentionSpan = {
  start: number;
  end: number;
  kind: "user" | "agent" | "summon" | "reference";
  invalid?: boolean;
  self?: boolean;
  interrupt?: boolean;
  face?: FaceOf;
};

export function composerMentionSpans(
  text: string,
  index: MentionReadIndex | null,
  currentUserIdentityId?: string,
  busyInstances: readonly BusyMentionInstance[] = [],
): ComposerMentionSpan[] {
  if (!/[@＠]/u.test(text)) return [];
  const handoffMentions = parseHandoffInstanceMentions(text);
  const autoLaunchMentions = parseAutoLaunchMentions(text);
  const handoffs: ComposerMentionSpan[] = handoffMentions.map((mention) => {
    const harness =
      mention.tags.harness
      ?? (!mention.conditionFirst && !isAutoHandoffSuccessor(mention.successorName)
        ? agentPresetForLauncher(mention.successorName)?.id
        : undefined);
    return {
      start: mention.start,
      end: mention.end,
      kind: "summon",
      ...(mention.error ? { invalid: true } : {}),
      ...(harness ? { face: { kind: "agent" as const, name: harness, harness } } : {}),
    };
  });
  const autoLaunches: ComposerMentionSpan[] = autoLaunchMentions.map((mention) => ({
    start: mention.start,
    end: mention.end,
    kind: "summon" as const,
    ...(mention.error ? { invalid: true } : {}),
    ...(mention.tags.harness
      ? { face: { kind: "agent" as const, name: mention.tags.harness, harness: mention.tags.harness } }
      : {}),
  }));
  const boundDeclarations: ComposerMentionSpan[] = parseBoundCollaboratorDeclarations(text)
    .filter((decl) => decl.parsed.conditions.length > 0)
    .map((decl) => {
      const harness = decl.parsed.tags.harness ?? agentPresetForLauncher(decl.agent)?.id;
      const face: FaceOf = harness
        ? { kind: "agent", name: harness, harness }
        : (index?.byToken.get(decl.agent.toLowerCase())?.face ?? { kind: "agent", name: decl.agent });
      return {
        start: decl.start,
        end: decl.end,
        kind: "summon" as const,
        ...(decl.parsed.error ? { invalid: true } : {}),
        face,
      };
    });

  const canInterrupt =
    busyInstances.length > 0
    && autoLaunchMentions.length === 0
    && handoffMentions.length === 0
    && !HANDOFF_INSTANCE_MENTION_AT_CARET_RE.test(text)
    && parseRebornInstanceMentions(text).length === 0
    && !parseAgentStopInvocation(text)
    && !parseAgentInterruptInvocation(text)
    && parseAgentControlInvocations(text).length === 0
    && parseAgentGoalInvocations(text).length === 0;
  const opContext = operationalMentionContext(text);
  const written = withWrittenInvocationTargets(index ?? { tokens: [], byToken: new Map() }, text);

  const memberSpans: ComposerMentionSpan[] = [];
  if (written.tokens.length) {
    for (const match of scanMentionAddresses(text, written.tokens)) {
      const target = written.byToken.get(match.token);
      if (!target || !isOperationalMentionSpan(text, match.start, match.end, opContext)) continue;
      const address = text.slice(match.start, match.end);
      const interrupt =
        canInterrupt
        && target.kind === "agent"
        && busyInstances.some((instance) =>
          addressesInstance(address, {
            names: [instance.agentName, instance.id],
            ordinal: instance.channelInstanceId,
          }),
        );
      memberSpans.push({
        start: match.start,
        end: match.end,
        kind: target.kind,
        face: target.face,
        ...(currentUserIdentityId && target.subjectId === currentUserIdentityId ? { self: true } : {}),
        ...(interrupt ? { interrupt: true } : {}),
      });
    }
  }

  const broadcastSpans: ComposerMentionSpan[] = [];
  if (canInterrupt) {
    const broadcastTokens = mentionAddressTokens(MENTION_BROADCAST_NAMES);
    for (const match of scanMentionAddresses(text, broadcastTokens)) {
      if (!isOperationalMentionSpan(text, match.start, match.end, opContext)) continue;
      broadcastSpans.push({ start: match.start, end: match.end, kind: "agent", interrupt: true });
    }
  }

  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      mentionPlanComposerSpansJson(
        encodeMbtSentinelJson({
          handoffs,
          autoLaunches,
          boundDeclarations,
          memberSpans,
          broadcastSpans,
        }),
      ),
    ) as ComposerMentionSpan[],
  );
}
