import { memberReadCursorAdvance, mentionReadState } from "@xmatrix/core-mbt";
import { channelInstanceAddress, channelPresenceInstances, existingInstanceMentionScanner } from "@xmatrix/protocol";
/**
 * Mention read state, resolved where the `@` is written.
 *
 * A Channel member's read cursor (`ChannelSnapshot.memberReadSequences`) is
 * the same durable fact the caller sees as `readSequence`, projected for every
 * member. A mention is read exactly when the mentioned member's cursor has
 * reached the message's sequence, so this module holds the two pure pieces the
 * renderer needs: which member a mention token points at, and what that
 * member's cursor says about one message.
 *
 * A server-sent `ChannelMessage.mentionReadStatuses` entry, when present, wins:
 * it is the Hub's own judgement for targets a client cannot resolve.
 */
import type {
  ChannelMentionReadState,
  ChannelMentionReadStatus,
  CommandResultInterrupt,
  FaceOf,
  SerializedAgentLaunch,
  ChannelSnapshot,
  LiveChannel,
} from "@xmatrix/protocol";
import { HANDOFF_INSTANCE_MENTION_AT_CARET_RE, MENTION_BROADCAST_NAMES, addressesInstance, agentPresetForLauncher, isAutoHandoffSuccessor, isChannelResidentInstance, isOperationalMentionSpan, mentionAddressTokens, operationalMentionContext, parseAgentControlInvocations, parseAgentGoalInvocations, parseAgentInterruptInvocation, parseAgentStopInvocation, parseAutoLaunchMentions, parseBoundCollaboratorDeclarations,
  parseHandoffInstanceMentions, parseHarnessCapabilityMentions, parseRebornInstanceMentions, scanMentionAddresses } from "@xmatrix/protocol";

import type { MentionCandidate, MentionInstanceTargetScope } from "./mention-complete";
import {
  buildMentionDirectory,
  createMentionAddressResolver,
  type MentionDirectory,
  type MentionDirectoryEntry,
} from "./mention-directory";
import { addressedAgentFace, launchFace } from "./mention-invocation-state";

export type MentionReadTarget = {
  /** Durable subject identity used by delivery cursors. */
  subjectId: string;
  kind: "user" | "agent";
  label: string;
  /** Whose face the chip shows (protocol faces.ts). */
  face: FaceOf;
  /** A written lifecycle phrase the Channel index could not resolve yet. It
      still gets the `@` highlight, but it must never borrow a real member's
      read cursor, so its read state is always `unknown`. */
  unresolved?: boolean;
};

export type MentionSegment =
  | { kind: "text"; text: string }
  /** `token` is the address that resolved this mention, so the renderer can
      swap just that prefix for the reader-facing name. */
  | { kind: "mention"; text: string; token: string; target: MentionReadTarget };

/**
 * What a mention reads as.
 *
 * New mentions use display names. Existing handle mentions render with the
 * current display name too, while retaining the original message text.
 *
 * Control syntax is not identity, so a written tail (`:new`, `:once`, an
 * instance ordinal, `:reborn`, `:handoff:@successor`) is preserved exactly as
 * the sender typed it and follows the name. `@eevee:3:reborn` therefore reads
 * as `@Legend Wang:3:reborn`: the reader sees who, and the command survives.
 */
export function mentionChipLabel(text: string, targetLabel: string, token?: string): string {
  const source = text.trim().replace(/^[@＠]/u, "");
  const label = targetLabel.trim().replace(/^[@＠]/u, "");
  if (!source) return label;
  if (!label || !token) return source;
  // Only the identity prefix is swapped, and only when it is the token that
  // actually resolved this mention -- never a coincidental prefix of the tail.
  const prefix = source.slice(0, token.length);
  if (prefix.toLowerCase() !== token.toLowerCase()) return source;
  return `${label}${source.slice(token.length)}`;
}

/** Token → member. Ordering and matching come from the shared grammar. */
export type MentionReadIndex = {
  tokens: string[];
  byToken: Map<string, MentionReadTarget>;
};

/** Display names and legacy handles share one ambiguity-checked namespace. */
export function buildMentionReadIndex(
  candidates: readonly MentionCandidate[],
  presence?: LiveChannel["presence"],
): MentionReadIndex {
  const broadcast = new Set<string>(MENTION_BROADCAST_NAMES);
  const entries: MentionDirectoryEntry<MentionReadTarget>[] = [];
  for (const candidate of candidates) {
    const target = mentionReadTarget(candidate);
    if (!target) continue;
    const tokens = mentionTokensFor(candidate).filter(token => !broadcast.has(token));
    if (tokens.length === 0) continue;
    entries.push({ name: tokens[0]!, aliases: tokens.slice(1), target });
  }
  // Autocomplete groups Agents by name. Index full addresses independently
  // inside `MentionDirectory.byInstance`, so conflicting launch names cannot
  // remove an unambiguous `name:N`.
  for (const instance of channelPresenceInstances(presence)) {
    const { id, agentName, channelInstanceId, registration } = instance;
    const address = channelInstanceAddress(instance);
    const ordinal = String(address.ordinal ?? "").trim();
    if (!/^[1-9]\d*$/u.test(ordinal)) continue;
    const names = [...address.names]
      .map(name => name?.trim() ?? "")
      .filter(name => Boolean(name) && !broadcast.has(name.toLowerCase()));
    if (names.length === 0) continue;
    entries.push({
      name: names[0]!,
      aliases: names.slice(1),
      ordinal,
      instanceOnly: true,
      target: {
        subjectId: agentSubjectId(id),
        kind: "agent",
        label: `${agentName}:${channelInstanceId}`,
        face: addressedAgentFace({ name: agentName, instanceId: id, harness: registration.harness }),
      },
    });
  }
  const directory = buildMentionDirectory(entries, target => target.subjectId);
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
  const byInstance = new Map<string, MentionReadTarget>();
  const byName = new Map<string, MentionReadTarget>();
  const nameCounts = new Map<string, number>();
  for (const [token, target] of index.byToken) {
    const ordinalMatch = /^(.+):([1-9]\d*)$/u.exec(token);
    if (ordinalMatch) {
      byInstance.set(token, target);
    } else {
      byName.set(token, target);
      nameCounts.set(token, 1);
    }
  }
  for (const token of index.tokens) {
    if (!index.byToken.has(token) && !MENTION_BROADCAST_NAMES.includes(token)) {
      nameCounts.set(token, Math.max(nameCounts.get(token) ?? 0, 2));
    }
  }
  return { byInstance, byName, nameCounts };
}

/** Humans accept their displayed name and their existing handle. */
function mentionTokensFor(candidate: MentionCandidate): string[] {
  if (candidate.kind === "user") {
    return mentionAddressTokens([candidate.name, candidate.handle].filter(Boolean) as string[]);
  }
  return mentionAddressTokens([candidate.id, candidate.mention, candidate.name].filter(Boolean) as string[]);
}

function agentSubjectId(id: string): string {
  return id.startsWith("agent:") ? id : `agent:${id}`;
}

function mentionReadTarget(candidate: MentionCandidate): MentionReadTarget | undefined {
  const label = candidate.name?.trim();
  if (!label) return undefined;
  if (candidate.kind === "user") {
    // Human candidates already carry the channel identity form `user:<id>`, which names their account.
    const subjectId = candidate.id.startsWith("user:") ? candidate.id : `user:${candidate.id}`;
    return { subjectId, kind: "user", label,
      face: candidate.face ?? { kind: "user", id: subjectId.slice("user:".length), name: label } };
  }
  if (candidate.kind !== "agent" || !candidate.id) return undefined;
  return {
    subjectId: agentSubjectId(candidate.id),
    kind: "agent",
    label,
    face: candidate.face ?? { kind: "agent", name: label },
  };
}

/**
 * Split one plain-text run into text and resolved mentions. Only members of
 * this Channel produce a mention segment: unresolved `@text` stays text, so a
 * chip never claims a read state for someone the Channel does not know.
 */
export function splitMentionSegments(
  text: string,
  index: MentionReadIndex | null,
): MentionSegment[] {
  if (!text || !index || index.tokens.length === 0) {
    return text ? [{ kind: "text", text }] : [];
  }
  const segments: MentionSegment[] = [];
  let plainFrom = 0;
  for (const match of scanMentionAddresses(text, index.tokens)) {
    const target = index.byToken.get(match.token);
    if (!target) continue;
    if (match.start > plainFrom) {
      segments.push({ kind: "text", text: text.slice(plainFrom, match.start) });
    }
    segments.push({
      kind: "mention",
      text: text.slice(match.start, match.end),
      token: match.token,
      target,
    });
    plainFrom = match.end;
  }
  if (plainFrom < text.length) segments.push({ kind: "text", text: text.slice(plainFrom) });
  return segments;
}

export type MentionReadResolution = {
  state: ChannelMentionReadState;
  readAt?: string;
};

/**
 * Read state of one mention on one message. Unknown is the honest answer for a
 * message with no sequence (an optimistic outbound row) and for a Channel
 * payload that carries no member read projection at all.
 */
export function mentionReadResolution(input: {
  target: MentionReadTarget;
  messageSequence?: number;
  memberReadSequences?: Record<string, number>;
  serverStatuses?: readonly ChannelMentionReadStatus[];
}): MentionReadResolution {
  const server = input.serverStatuses?.find(
    (status) => mentionStatusSubjectId(status) === input.target.subjectId,
  );
  const state = mentionReadState({
    unresolved: Boolean(input.target.unresolved),
    serverState: server?.status,
    messageSequence: input.messageSequence,
    hasMemberMap: Boolean(input.memberReadSequences),
    memberSequence: input.memberReadSequences?.[input.target.subjectId],
  });
  return { state, ...(server && server.status !== "unknown" && !input.target.unresolved && server.readAt ? { readAt: server.readAt } : {}) };
}

/**
 * Mention subjects that cannot read anything right now: an Instance whose
 * machine is unreachable, and an Agent whose every Channel Instance is one.
 * A resting Instance elsewhere still wakes on the mention, so it keeps its
 * Agent off this set. Presence only: it says why a mention stays unread.
 */
export function machineOfflineMentionSubjects(
  channel: Pick<LiveChannel, "presence"> | null | undefined,
): ReadonlySet<string> {
  const subjects = new Set<string>();
  for (const instance of channelPresenceInstances(channel?.presence)) {
    if (isChannelResidentInstance(instance) && instance.status === "offline" && instance.offlineReason === "machine_offline") {
      const subject = agentSubjectId(instance.id);
      subjects.add(`${subject}:${instance.id}`);
      subjects.add(subject);
    }
  }
  return subjects;
}

function mentionStatusSubjectId(status: ChannelMentionReadStatus): string {
  if (status.targetId.includes(":")) return status.targetId;
  return status.targetKind === "user" ? `user:${status.targetId}` : `agent:${status.targetId}`;
}

/**
 * Merge one live `channel_member_read_updated` cursor into a Channel. A cursor
 * only ever moves forward, so a late or duplicated frame can never roll one
 * member's read state back.
 */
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

/**
 * Apply one live `channel_member_read_updated` frame to the Channel list. A
 * malformed or unknown frame leaves the list untouched, by identity, so the
 * caller can apply it unconditionally.
 */
export function applyMemberReadEvent(
  channels: ChannelSnapshot[],
  event: { channelId?: string; metadata?: Record<string, unknown> },
): ChannelSnapshot[] {
  const channelId = typeof event.channelId === "string" ? event.channelId : "";
  const subjectId = typeof event.metadata?.subjectId === "string" ? event.metadata.subjectId : "";
  const readSequence = Number(event.metadata?.readSequence);
  if (!channelId || !subjectId) return channels;
  return channels.map((channel) => channel.id === channelId
    ? withMemberReadSequence(channel, subjectId, readSequence)
    : channel);
}

/** A pending Agent need not have joined yet. Resolve its chip from the exact
 * Channel-authorized launch catalog without changing membership/read authority.
 * A unique launch may name a harness that membership left ambiguous (`@codex`
 * when several Codex Profiles share the Space). Conflicting launches keep the
 * shared name unresolved, so callers overlay one message's launches. */
export function withInvocationMentionTargets(index: MentionReadIndex,
  launches: readonly SerializedAgentLaunch[]): MentionReadIndex {
  // Most messages launch nobody: the index is the answer, and is not copied per text run.
  if (launches.length === 0) return index;
  const byToken = new Map(index.byToken);
  const ambiguous = new Set(index.tokens.filter(token => !byToken.has(token)));
  const launchByToken = new Map<string, { profile: string; label: string; face: FaceOf }>();
  const launchConflict = new Set<string>();
  for (const launch of launches) {
    if (!launch.targetName) continue;
    const source = launch.sourceMention?.replace(/^[@＠]/u, "");
    // Instance IDs contain colons. Consume the whole authoritative identity
    // before preserving the lifecycle/repository tail for display.
    const profile = launch.instanceId;
    const writtenToken = source && (source === profile || source.startsWith(`${profile}:`))
      ? profile : source?.match(/^([^:\s]+)/u)?.[1];
    if (writtenToken === "agent") continue;
    for (const token of mentionAddressTokens([launch.targetName, ...(writtenToken ? [writtenToken] : [])])) {
      if (launchConflict.has(token)) continue;
      const bound = launchByToken.get(token);
      if (bound && bound.profile !== profile) {
        launchByToken.delete(token);
        launchConflict.add(token);
        continue;
      }
      launchByToken.set(token, { profile, label: launch.targetName, face: launchFace(launch, launch.targetName) });
    }
  }
  for (const token of launchConflict) {
    byToken.delete(token);
    ambiguous.add(token);
  }
  for (const [token, bound] of launchByToken) {
    if (launchConflict.has(token)) continue;
    ambiguous.delete(token);
    byToken.set(token, { subjectId: bound.profile, kind: "agent", label: bound.label, face: bound.face });
  }
  return { byToken, tokens: mentionAddressTokens([...byToken.keys(), ...ambiguous]) };
}

/**
 * The `@` is the user's own shout, so it must keep its highlight even when the
 * launch evidence that names its target has not arrived yet (or the Channel's
 * membership left a shared name ambiguous). A harness capability shout
 * (`@codex`) addresses a harness, not a unique member: the written phrase gets
 * an unresolved Agent target the moment it renders, so the chip appears
 * immediately, shows `unknown`, and is replaced by the launch-backed chip the
 * moment `withInvocationMentionTargets` can name it.
 */
export function withWrittenInvocationTargets(index: MentionReadIndex, text: string): MentionReadIndex {
  if (!/[@＠]/u.test(text)) return index;
  const byToken = new Map(index.byToken);
  const ambiguous = new Set(index.tokens.filter(token => !byToken.has(token)));
  const resolve = createMentionAddressResolver(directoryFromMentionReadIndex(index));
  // An unknown ordinal on a known name must never pick up a sibling's
  // cursor via the scanner's shorter bare-name match.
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
    if (resolved.kind !== "unresolved_capability" || !resolved.target || byToken.get(name)?.kind !== "agent") continue;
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

/** Busy live Instances in this Channel whose active turn an `@` cancels. */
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

/** Recorded turn interrupts on a message that match this rendered mention chip. */
export function mentionInterruptMatches(
  text: string,
  target: Pick<MentionReadTarget, "subjectId" | "kind" | "unresolved">,
  interrupts: readonly CommandResultInterrupt[] | undefined,
): CommandResultInterrupt[] {
  if (!interrupts?.length || target.kind !== "agent") return [];
  const hasOrdinal = /[:：][1-9]\d*(?:$|[\s\]}),.;!?])/u.test(text);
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
  /** `reference` is a picked channel or page the draft shows by name. */
  kind: "user" | "agent" | "summon" | "reference";
  invalid?: boolean;
  self?: boolean;
  /** Sending this draft as written interrupts a currently busy Instance's turn. */
  interrupt?: boolean;
  /** The face the sent chip leads with, drawn over the `@`: a member's, or the harness a summon names. `@auto` has none yet. */
  face?: FaceOf;
};

/**
 * The spans a draft's highlight paints: exactly what the sent message will
 * render as a chip. A summon comes from the launch grammar; any other `@`
 * must resolve to a Channel member through the same scanner and index the
 * timeline uses, so unknown names, `@` inside code or a quote, and the CJK
 * text after a name stay unpainted rather than promising a chip that never
 * appears.
 */
export function composerMentionSpans(text: string, index: MentionReadIndex | null,
  currentUserIdentityId?: string, busyInstances: readonly BusyMentionInstance[] = []): ComposerMentionSpan[] {
  if (!/[@＠]/u.test(text)) return [];
  const handoffMentions = parseHandoffInstanceMentions(text);
  const autoLaunchMentions = parseAutoLaunchMentions(text);
  const handoffs: ComposerMentionSpan[] = handoffMentions.map(mention => {
    const harness = mention.tags.harness ?? (!mention.conditionFirst && !isAutoHandoffSuccessor(mention.successorName)
      ? agentPresetForLauncher(mention.successorName)?.id : undefined);
    return {
      start: mention.start, end: mention.end, kind: "summon",
      ...(mention.error ? { invalid: true } : {}),
      ...(harness ? { face: { kind: "agent" as const, name: harness, harness } } : {}),
    };
  });
  const boundDeclarations = parseBoundCollaboratorDeclarations(text);
  const spans: ComposerMentionSpan[] = [
    ...handoffs,
    ...autoLaunchMentions
      .filter(mention => !handoffs.some(span => mention.start >= span.start && mention.start < span.end))
      .map(mention => ({
        start: mention.start, end: mention.end, kind: "summon" as const,
        ...(mention.error ? { invalid: true } : {}),
        ...(mention.tags.harness ? { face: { kind: "agent" as const, name: mention.tags.harness, harness: mention.tags.harness } } : {}),
      })),
    ...boundDeclarations
      .filter(decl => decl.parsed.conditions.length > 0 && !handoffs.some(span => decl.start >= span.start && decl.start < span.end))
      .map(decl => {
        const harness = decl.parsed.tags.harness ?? agentPresetForLauncher(decl.agent)?.id;
        const face: FaceOf = harness
          ? { kind: "agent", name: harness, harness }
          : (index?.byToken.get(decl.agent.toLowerCase())?.face ?? { kind: "agent", name: decl.agent });
        return {
          start: decl.start, end: decl.end, kind: "summon" as const,
          ...(decl.parsed.error ? { invalid: true } : {}),
          face,
        };
      }),
  ];
  // A handoff still being written (`@codex:1:handoff:@`, as the Hand off button fills it) is a command to be,
  // not an address: it says nothing of interrupting while its successor is chosen.
  const canInterrupt = busyInstances.length > 0 &&
    autoLaunchMentions.length === 0 &&
    handoffMentions.length === 0 &&
    !HANDOFF_INSTANCE_MENTION_AT_CARET_RE.test(text) &&
    parseRebornInstanceMentions(text).length === 0 &&
    !parseAgentStopInvocation(text) &&
    !parseAgentInterruptInvocation(text) &&
    parseAgentControlInvocations(text).length === 0 &&
    parseAgentGoalInvocations(text).length === 0;
  const opContext = operationalMentionContext(text);
  const written = withWrittenInvocationTargets(index ?? { tokens: [], byToken: new Map() }, text);
  if (written.tokens.length) {
    for (const match of scanMentionAddresses(text, written.tokens)) {
      const target = written.byToken.get(match.token);
      if (!target || !isOperationalMentionSpan(text, match.start, match.end, opContext)) continue;
      if (spans.some(span => span.start < match.end && match.start < span.end)) continue;
      const address = text.slice(match.start, match.end);
      const interrupt = canInterrupt && target.kind === "agent" && busyInstances.some((instance) =>
        addressesInstance(address, { names: [instance.agentName, instance.id], ordinal: instance.channelInstanceId }));
      spans.push({ start: match.start, end: match.end, kind: target.kind, face: target.face,
        ...(currentUserIdentityId && target.subjectId === currentUserIdentityId ? { self: true } : {}),
        ...(interrupt ? { interrupt: true } : {}) });
    }
  }
  if (canInterrupt) {
    const broadcastTokens = mentionAddressTokens(MENTION_BROADCAST_NAMES);
    for (const match of scanMentionAddresses(text, broadcastTokens)) {
      if (!isOperationalMentionSpan(text, match.start, match.end, opContext)) continue;
      if (spans.some(span => span.start < match.end && match.start < span.end)) continue;
      spans.push({ start: match.start, end: match.end, kind: "agent", interrupt: true });
    }
  }
  return spans.sort((left, right) => left.start - right.start);
}
