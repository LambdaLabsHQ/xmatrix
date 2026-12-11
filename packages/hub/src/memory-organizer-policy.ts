import {
  memoryOrganizerActionGate,
  memoryOrganizerRunEligibility,
  memoryOrganizerWriteGuard,
  type MemoryOrganizerActionGate,
  type MemoryOrganizerRunEligibility,
  type MemoryOrganizerWriteGuard,
} from "@xmatrix/core-mbt";
import { pageBlocks, replacePageSection } from "@xmatrix/protocol";
import { evaluateSpaceFeatureFlag } from "./block-revision-flag";
import type { Env } from "./types";

/** A Flow must stay quiet for at least this long before Layer-2 automatic Memory organization triggers. */
export const MEMORY_ORGANIZER_QUIET_THRESHOLD_MS = 120_000;
/** Minimum total characters for a single-message Flow to qualify for Layer-2 Memory organization. */
export const MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS = 200;

type MemoryOrganizerFlagEnv = Pick<Env, "MEMORY_ORGANIZER_ENABLED" | "MEMORY_ORGANIZER_SPACE_IDS">;

export function isMemoryOrganizerEnabled(env: MemoryOrganizerFlagEnv, spaceId?: string): boolean {
  return evaluateSpaceFeatureFlag(env.MEMORY_ORGANIZER_ENABLED, env.MEMORY_ORGANIZER_SPACE_IDS, spaceId);
}

const REQUEST_PATTERN =
  /^memory-organizer:([^:]{1,100}):([^:]{1,100}):(\d{1,12}):r(\d{1,12}):[0-9a-f-]{36}(:retry)?$/u;

export interface ParsedMemoryOrganizerRequest {
  readonly channelId: string;
  readonly spaceId: string;
  readonly throughSequence: number;
  readonly throughContentRevision: number;
  readonly retried?: true;
}

export function buildMemoryOrganizerRequestId(input: {
  readonly channelId: string;
  readonly spaceId: string;
  readonly throughSequence: number;
  readonly throughContentRevision: number;
  readonly retry?: boolean;
}): string {
  const seq = Math.max(0, Math.trunc(input.throughSequence));
  const rev = Math.max(0, Math.trunc(input.throughContentRevision));
  return `memory-organizer:${input.channelId}:${input.spaceId}:${seq}:r${rev}:${crypto.randomUUID()}${input.retry ? ":retry" : ""}`;
}

export function memoryOrganizerRequest(requestId: string): ParsedMemoryOrganizerRequest | null {
  const match = REQUEST_PATTERN.exec(requestId);
  if (!match) return null;
  return {
    channelId: match[1]!,
    spaceId: match[2]!,
    throughSequence: Number(match[3]),
    throughContentRevision: Number(match[4]),
    ...(match[5] ? { retried: true as const } : {}),
  };
}

export type MemoryOrganizerDecision =
  | { readonly action: "skip"; readonly reason?: string }
  | { readonly action: "update_section"; readonly pageId: string; readonly sectionId: string; readonly body: string; readonly summary?: string }
  | { readonly action: "create_page"; readonly parentPageId: string | null; readonly title: string; readonly body: string; readonly summary?: string };

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  let candidate = trimmed;
  if (trimmed.length >= 6 && trimmed.startsWith("```") && trimmed.endsWith("```")) {
    const afterFence = trimmed.slice(3, -3);
    candidate = (/^json/iu.test(afterFence) ? afterFence.slice(4) : afterFence).trim();
  }
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function nonEmptyString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

/**
 * Parses and validates the strict 3-way JSON decision emitted by the Layer-2 Memory Organizer
 * through the Z3-proved `memoryOrganizerActionGate`. Returns `null` on malformed or invalid payloads.
 */
export function parseMemoryOrganizerAnswer(raw: string): {
  readonly decision: MemoryOrganizerDecision;
  readonly gate: MemoryOrganizerActionGate;
} | null {
  const obj = extractJsonObject(raw);
  if (!obj) return null;
  const action = obj.action;
  if (action !== "skip" && action !== "update_section" && action !== "create_page") return null;

  const pageId = nonEmptyString(obj.pageId, 128);
  const sectionId = nonEmptyString(obj.sectionId, 128);
  const title = nonEmptyString(obj.title, 160);
  const body = nonEmptyString(obj.body, 32_000);
  const summary = nonEmptyString(obj.summary, 240) ?? undefined;
  const reason = nonEmptyString(obj.reason, 240) ?? undefined;
  const parentPageId = nonEmptyString(obj.parentPageId, 128);

  const gate = memoryOrganizerActionGate({
    action,
    hasTargetPage: Boolean(pageId),
    hasSectionId: Boolean(sectionId),
    hasTitle: Boolean(title),
    hasNonEmptyBody: Boolean(body),
  });

  if (gate === "reject_invalid") return null;
  if (gate === "noop_skip") {
    return { gate, decision: { action: "skip", ...(reason ? { reason } : {}) } };
  }
  if (gate === "apply_update_section") {
    return {
      gate,
      decision: {
        action: "update_section",
        pageId: pageId!,
        sectionId: sectionId!,
        body: body!,
        ...(summary ? { summary } : {}),
      },
    };
  }
  return {
    gate,
    decision: {
      action: "create_page",
      parentPageId: parentPageId ?? null,
      title: title!,
      body: body!,
      ...(summary ? { summary } : {}),
    },
  };
}

/**
 * Evaluates whether a Flow is eligible for Layer-2 Memory Organization using the Z3-proved
 * `memoryOrganizerRunEligibility` state machine.
 */
export function evaluateMemoryOrganizerEligibility(input: {
  readonly currentSequence: number;
  readonly currentContentRevision: number;
  readonly lastOrganizedSequence: number;
  readonly lastOrganizedContentRevision: number;
  readonly quietElapsedMs: number;
  readonly hasInFlight: boolean;
  readonly quietThresholdMs?: number;
}): MemoryOrganizerRunEligibility {
  const watermarkCurrent =
    input.currentSequence <= input.lastOrganizedSequence
    && input.currentContentRevision <= input.lastOrganizedContentRevision;
  return memoryOrganizerRunEligibility({
    hasNewMessages: input.currentSequence > 0,
    quietElapsedMs: input.quietElapsedMs,
    quietThresholdMs: input.quietThresholdMs ?? MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
    hasInFlight: input.hasInFlight,
    watermarkCurrent,
  });
}

/**
 * Evaluates the Z3-proved privacy & governance write guardrail before writing to Memory.
 * Also returns the privacy-preserving `accessMode` for newly created Memory pages
 * (a closed Flow always creates `restricted` Memory so visibility can never widen silently).
 */
export function evaluateMemoryOrganizerWrite(input: {
  readonly flowMode: string | undefined;
  readonly targetAccessMode: "open" | "restricted";
  readonly targetIsGovernance: boolean;
  readonly targetAgentSuggestOnly: boolean;
  readonly targetCanEdit: boolean;
}): {
  readonly guard: MemoryOrganizerWriteGuard;
  readonly newPageAccessMode: "open" | "restricted";
} {
  const flowIsClosed = input.flowMode === "closed";
  const guard = memoryOrganizerWriteGuard({
    flowIsClosed,
    targetIsOpen: input.targetAccessMode === "open",
    targetIsGovernance: input.targetIsGovernance,
    targetAgentSuggestOnly: input.targetAgentSuggestOnly,
    targetCanEdit: input.targetCanEdit,
  });
  return {
    guard,
    newPageAccessMode: flowIsClosed ? "restricted" : "open",
  };
}

/**
 * Applies a Layer-2 Memory Organizer `update_section` body to a target page:
 * 1. Exact block-id match via `replacePageSection`.
 * 2. Case-insensitive heading-title match against existing sections.
 * 3. Clean append when `sectionBody` begins with a `## ` heading and no matching section exists yet.
 */
export function applyMemoryOrganizerSectionUpdate(
  targetBody: string,
  sectionId: string,
  sectionBody: string,
): { readonly updatedBody: string; readonly resolvedSectionId: string } | null {
  const direct = replacePageSection(targetBody, sectionId, sectionBody);
  if (direct && direct !== targetBody) {
    return { updatedBody: direct, resolvedSectionId: sectionId };
  }

  const normalizedQuery = sectionId.trim().toLowerCase();
  const blocks = pageBlocks(targetBody);
  const byTitle = blocks.find((block) =>
    block.id.toLowerCase() === normalizedQuery || block.title.trim().toLowerCase() === normalizedQuery,
  );
  if (byTitle) {
    const matched = replacePageSection(targetBody, byTitle.id, sectionBody);
    if (matched && matched !== targetBody) {
      return { updatedBody: matched, resolvedSectionId: byTitle.id };
    }
  }

  const trimmedSection = sectionBody.trim();
  if (/^##\s+\S/u.test(trimmedSection)) {
    const base = targetBody.trimEnd();
    const appended = base ? `${base}\n\n${trimmedSection}\n` : `${trimmedSection}\n`;
    if (appended !== targetBody) {
      const createdBlocks = pageBlocks(appended);
      const lastHeading = createdBlocks[createdBlocks.length - 1];
      return { updatedBody: appended, resolvedSectionId: lastHeading?.id ?? sectionId };
    }
  }

  return null;
}
