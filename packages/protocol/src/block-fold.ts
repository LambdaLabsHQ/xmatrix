/**
 * Unified block-level fold presentation (`xmatrixFold`) and human-side quiet
 * delivery (`xmatrixQuiet` / `xmatrix.quiet`) primitives.
 *
 * Design invariants:
 * - `fold` is a presentation property any block may declare (1-line summary at
 *   rest, expandable in place with full comment & co-edit support where allowed).
 * - `quiet` is a human-attention property strictly reserved for system/app live
 *   source blocks: keeps them out of unread counts, sidebar previews, push
 *   notifications, and `activity_at` bumps, WITHOUT suppressing unified Agent
 *   evaluation wake (`isAgentContextMessage` remains `false`).
 * - Legacy ` ```superseded ` fenced blocks resolve into the exact same
 *   `ResolvedBlockFold` shape so clients render one unified disclosure shell.
 */
import { unwrapMarkdownLinks } from "./conversation-name.js";
import { parseSupersededBlock } from "./superseded-block.js";

/** Reserved metadata key storing a block's shared default fold declaration. */
export const BLOCK_FOLD_METADATA_KEY = "xmatrixFold" as const;

/** Reserved metadata key marking a Hub/App live source block as human-side quiet. */
export const BLOCK_QUIET_METADATA_KEY = "xmatrixQuiet" as const;

/**
 * Timeline `message_kind` for human-side quiet live source blocks.
 * Excluded from unread counts, sidebar `lastMessage` previews, and `activity_at`
 * bumps, while remaining eligible for unified Agent evaluation wake.
 */
export const CHANNEL_QUIET_MESSAGE_KIND = "xmatrix.quiet" as const;

export const BLOCK_FOLD_KINDS = [
  "source",
  "appendix",
  "process",
  "superseded",
  "context",
] as const;

export type BlockFoldKind = (typeof BLOCK_FOLD_KINDS)[number];

export interface BlockFold {
  readonly defaultCollapsed: boolean;
  readonly summary: string;
  readonly kind?: BlockFoldKind;
  readonly by?: string;
  readonly updatedAt?: string;
}

export interface ResolvedBlockFold extends BlockFold {
  readonly source: "metadata" | "legacy_superseded_fence";
  /** Prose body shown when expanded (strips legacy ` ```superseded ` fence header). */
  readonly displayBody: string;
}

export const BLOCK_FOLD_SUMMARY_MAX_CHARS = 180;
const BLOCK_FOLD_BY_MAX_CHARS = 80;
const BLOCK_FOLD_CONTROL_CHARS = /\p{Cc}/gu;
const VALID_FOLD_KINDS = new Set<string>(BLOCK_FOLD_KINDS);

function plainRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function sanitizeSingleLine(value: unknown, maxChars: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(BLOCK_FOLD_CONTROL_CHARS, " ").replace(/\s+/gu, " ").trim();
  if (!cleaned) return undefined;
  const chars = [...cleaned];
  if (chars.length <= maxChars) return cleaned;
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join("")}…`;
}

/**
 * Derives a compact 1-line summary from ordinary Markdown prose when a writer
 * folds a block without supplying an explicit summary.
 */
export function deriveDefaultBlockFoldSummary(body: string, maxChars = 120): string {
  const lines = body.replace(/\r\n/gu, "\n").split("\n");
  for (const rawLine of lines) {
    const stripped = unwrapMarkdownLinks(
      rawLine
        .trim()
        .replace(/^#{1,6}\s+/u, "")
        .replace(/^(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/u, "")
        .replace(/^>\s*/u, "")
        .replace(/^```[\w-]*$/u, ""),
    )
      .replace(/[*_`~]/gu, "")
      .trim();
    if (!stripped) continue;
    const summary = sanitizeSingleLine(stripped, maxChars);
    if (summary) return summary;
  }
  return "Collapsed block";
}

/**
 * Validates and normalizes an incoming block fold declaration.
 * Returns `undefined` when invalid or when `defaultCollapsed` is not `true`
 * (an unfolded block stores no fold metadata).
 */
export function normalizeBlockFold(
  value: unknown,
  fallbackBody?: string,
): BlockFold | undefined {
  const raw = plainRecord(value);
  if (!raw) return undefined;
  if (raw.defaultCollapsed !== true) return undefined;
  const summary = sanitizeSingleLine(raw.summary, BLOCK_FOLD_SUMMARY_MAX_CHARS)
    ?? (typeof fallbackBody === "string" && fallbackBody.trim()
      ? deriveDefaultBlockFoldSummary(fallbackBody)
      : undefined);
  if (!summary) return undefined;
  const kind = typeof raw.kind === "string" && VALID_FOLD_KINDS.has(raw.kind)
    ? (raw.kind as BlockFoldKind)
    : undefined;
  const by = sanitizeSingleLine(raw.by, BLOCK_FOLD_BY_MAX_CHARS);
  const updatedAt = typeof raw.updatedAt === "string" && raw.updatedAt.trim() && Number.isFinite(Date.parse(raw.updatedAt))
    ? raw.updatedAt.trim()
    : undefined;
  return {
    defaultCollapsed: true,
    summary,
    ...(kind ? { kind } : {}),
    ...(by ? { by } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}

/** Extracts a validated `BlockFold` declaration from message metadata. */
export function blockFoldOf(metadata: unknown): BlockFold | undefined {
  const root = plainRecord(metadata);
  if (!root) return undefined;
  return normalizeBlockFold(root[BLOCK_FOLD_METADATA_KEY]);
}

/** Whether a message carries the Hub-only human-side quiet flag (`xmatrixQuiet: true`). */
export function isQuietMessage(metadata: unknown): boolean {
  const root = plainRecord(metadata);
  return root?.[BLOCK_QUIET_METADATA_KEY] === true;
}

/**
 * Resolves a block's unified fold presentation from either structured
 * `xmatrixFold` metadata or a legacy ` ```superseded ` fenced header.
 */
export function resolveBlockFold(input: {
  readonly body?: string;
  readonly metadata?: Record<string, unknown>;
}): ResolvedBlockFold | null {
  const body = typeof input.body === "string" ? input.body : "";
  const fromMeta = blockFoldOf(input.metadata);
  if (fromMeta) {
    return {
      ...fromMeta,
      source: "metadata",
      displayBody: body,
    };
  }
  const legacy = parseSupersededBlock(body);
  if (legacy) {
    const summary = legacy.by
      ? `已随 ${legacy.by} 变更过时：${legacy.reason}`
      : `已过时：${legacy.reason}`;
    return {
      defaultCollapsed: true,
      summary,
      kind: "superseded",
      ...(legacy.by ? { by: legacy.by } : {}),
      source: "legacy_superseded_fence",
      displayBody: legacy.originalBody,
    };
  }
  return null;
}
