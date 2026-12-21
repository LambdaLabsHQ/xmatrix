import {
  resolveMentionAddressPolicy,
  type MentionAddressResolutionKind,
} from "@xmatrix/core-mbt";

export interface MentionDirectoryEntry<Target> {
  readonly name: string;
  readonly aliases?: readonly string[];
  readonly ordinal?: string | number;
  /** When true, register only exact `name:ordinal` keys without binding bare names. */
  readonly instanceOnly?: boolean;
  readonly target: Target;
}

/**
 * Two-tier immutable mention index that keeps exact `(name, ordinal)` instance
 * addresses separate from bare-name uniqueness so multi-instance same-name
 * channels (`@antigravity:1`, `@antigravity:3`) never conflict-erase ordinal chips.
 */
export interface MentionDirectory<Target> {
  readonly byInstance: ReadonlyMap<string, Target>;
  readonly byName: ReadonlyMap<string, Target>;
  readonly nameCounts: ReadonlyMap<string, number>;
}

function normalizeNameKey(raw: string): string {
  return raw.trim().replace(/^[@＠]/u, "").toLowerCase();
}

export function normalizeInstanceAddressKey(name: string, ordinal: string | number): string {
  const cleanName = normalizeNameKey(name);
  const cleanOrdinal = String(ordinal).trim();
  return cleanName && cleanOrdinal ? `${cleanName}:${cleanOrdinal}` : "";
}

/**
 * Builds an immutable `MentionDirectory` from channel members, live/resting
 * instances, and launches without allowing bare-name collisions to delete
 * exact `name:ordinal` instance addresses.
 */
export function buildMentionDirectory<Target>(
  entries: readonly MentionDirectoryEntry<Target>[],
  identityOf: (target: Target) => string,
): MentionDirectory<Target> {
  const byInstance = new Map<string, Target>();
  const byName = new Map<string, Target>();
  const nameSubjects = new Map<string, Set<string>>();

  const registerName = (rawName: string, target: Target, subject: string) => {
    const key = normalizeNameKey(rawName);
    if (!key) return;
    let subjects = nameSubjects.get(key);
    if (!subjects) {
      subjects = new Set();
      nameSubjects.set(key, subjects);
    }
    subjects.add(subject);
    if (subjects.size === 1) {
      byName.set(key, target);
    } else {
      byName.delete(key);
    }
  };

  for (const entry of entries) {
    const subject = identityOf(entry.target);
    const names = [entry.name, ...(entry.aliases ?? [])];
    for (const rawName of names) {
      if (!entry.instanceOnly) {
        registerName(rawName, entry.target, subject);
      }
      if (entry.ordinal !== undefined && entry.ordinal !== "") {
        const instKey = normalizeInstanceAddressKey(rawName, entry.ordinal);
        if (instKey && !byInstance.has(instKey)) {
          byInstance.set(instKey, entry.target);
        }
      }
    }
  }

  const nameCounts = new Map<string, number>();
  for (const [key, subjects] of nameSubjects) {
    nameCounts.set(key, subjects.size);
  }
  return { byInstance, byName, nameCounts };
}

export interface MentionAddressLookupInput<Target> {
  readonly name: string;
  readonly ordinal?: string | number;
  readonly isOperational: boolean;
  readonly messageScopedTarget?: Target;
  readonly isBareCapability?: boolean;
  readonly createBareCapabilityTarget?: () => Target;
}

export interface ResolvedMentionAddress<Target> {
  readonly kind: MentionAddressResolutionKind;
  readonly target?: Target;
  readonly highlight: boolean;
  readonly borrowReadCursor: boolean;
}

/**
 * Higher-order mention resolver backed by Z3-proved `resolveMentionAddressPolicy`.
 * Guarantees exact `@name:ordinal` chips remain highlighted regardless of how
 * many same-name instances exist in the Channel, and never borrows read cursors
 * for unresolved capability shouts.
 */
export function createMentionAddressResolver<Target>(
  directory: MentionDirectory<Target>,
): (input: MentionAddressLookupInput<Target>) => ResolvedMentionAddress<Target> {
  return (input) => {
    const cleanName = normalizeNameKey(input.name);
    const hasOrdinal = input.ordinal !== undefined && String(input.ordinal).trim().length > 0;
    const exactKey = hasOrdinal ? normalizeInstanceAddressKey(cleanName, input.ordinal!) : "";
    const exactTarget = exactKey ? directory.byInstance.get(exactKey) : undefined;
    const uniqueTarget = cleanName ? directory.byName.get(cleanName) : undefined;
    const sameNameCount = cleanName ? (directory.nameCounts.get(cleanName) ?? 0) : 0;

    const decision = resolveMentionAddressPolicy({
      isOperational: input.isOperational,
      hasOrdinal,
      exactInstanceExists: exactTarget !== undefined,
      sameNameCount,
      hasMessageScopedTarget: input.messageScopedTarget !== undefined,
      isBareCapability: Boolean(input.isBareCapability),
    });

    let target: Target | undefined;
    switch (decision.kind) {
      case "exact_instance":
        target = exactTarget;
        break;
      case "unique_name":
        target = uniqueTarget;
        break;
      case "message_launch":
        target = input.messageScopedTarget;
        break;
      case "unresolved_capability":
        target = input.createBareCapabilityTarget?.();
        break;
      default:
        target = undefined;
    }
    return {
      kind: decision.kind,
      ...(target !== undefined ? { target } : {}),
      highlight: decision.highlight,
      borrowReadCursor: decision.borrowReadCursor,
    };
  };
}
