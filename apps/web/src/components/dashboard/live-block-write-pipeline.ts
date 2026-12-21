import { liveInsertEmptyShouldDismiss } from "@xmatrix/core-mbt";
import {
  diffBlockCommands,
  resolveBlockFlushPlan,
  stripMarkdownImages,
  type BlockFlushReason,
} from "@xmatrix/protocol";
import { liveBlockPauseLanding } from "./live-block-editor-helpers";

export type LiveBlockWriteReason = "pause" | "keepup" | "blur" | "shortcut" | "navigate";

export type LiveBlockCrdtSyncedAction = "attach" | "recommit" | "noop";

/**
 * Pure policy for handling a `ChannelBlockYjsSession` `"synced"` event:
 * - before CRDT is attached, attempt initial CRDT attach;
 * - once attached (e.g. after a WebSocket drop and reconnect), if local edits
 *   remain unconfirmed because auto-commit returned `false` while `synced` was
 *   false, re-arm auto-commit so the edits flush to Hub and wake Agents.
 */
export function resolveLiveBlockCrdtSyncedAction(input: {
  readonly crdtAttached: boolean;
  readonly hasUserDocChange: boolean;
}): LiveBlockCrdtSyncedAction {
  if (!input.crdtAttached) return "attach";
  if (input.hasUserDocChange) {
    return "recommit";
  }
  return "noop";
}

export interface LiveBlockCommitRequest {
  readonly reason: LiveBlockWriteReason;
  readonly closeAfter: boolean;
  readonly shortcutBody?: string;
}

export interface LiveBlockCommitPlanInput {
  readonly mode: "edit" | "insert";
  readonly isBoundInsert: boolean;
  readonly committedOnce: boolean;
  readonly reason: LiveBlockWriteReason;
  readonly closeAfter: boolean;
  readonly rawMd: string;
  readonly baselineMarkdown: string;
  readonly landedMarkdown: string;
  readonly hasUserDocChange: boolean;
  readonly initialDirty: boolean;
  readonly allowUnchangedShortcutCommit?: boolean;
  readonly totalAttachmentCount: number;
  readonly pendingAttachmentCount: number;
  readonly isZeroAgentChannel: boolean;
  readonly canDeleteEmpty?: boolean;
  readonly startsConversation?: boolean;
}

export type LiveBlockCommitPlan =
  | { readonly kind: "noop"; readonly shouldDismiss: boolean }
  | { readonly kind: "reject_incomplete"; readonly errorMessage: string }
  | { readonly kind: "hold"; readonly shouldDismiss: boolean }
  | { readonly kind: "delete_empty"; readonly shouldCloseAfter: boolean }
  | {
      readonly kind: "commit";
      readonly body: string;
      readonly holdsCommands: boolean;
      readonly hasIncompleteCommands: boolean;
      readonly shouldCloseAfter: boolean;
      readonly landsInPlace: boolean;
      readonly suppressAutoSummon: boolean;
      readonly hasPendingShortcutCommands: boolean;
    };

const REASON_PRIORITY: Record<LiveBlockWriteReason, number> = {
  keepup: 0,
  pause: 1,
  navigate: 2,
  blur: 3,
  shortcut: 4,
};

/**
 * Purely coalesces two commit requests queued while an earlier commit is in flight.
 * Stronger explicit reasons (`shortcut > blur > navigate > pause > keepup`) win,
 * `closeAfter` combines monotonically, and the latest
 * shortcut body is preserved so rapid second-Enter splitting still works.
 */
export function coalesceLiveBlockCommitRequest(
  existing: LiveBlockCommitRequest | null,
  incoming: LiveBlockCommitRequest,
): LiveBlockCommitRequest {
  if (!existing) return incoming;
  const reason = REASON_PRIORITY[incoming.reason] >= REASON_PRIORITY[existing.reason]
    ? incoming.reason
    : existing.reason;
  const closeAfter = existing.closeAfter || incoming.closeAfter;
  const shortcutBody = incoming.reason === "shortcut"
    ? incoming.shortcutBody
    : existing.shortcutBody;
  return {
    reason,
    closeAfter,
    ...(shortcutBody !== undefined ? { shortcutBody } : {}),
  };
}

/**
 * Pure commit-policy projection shared across CRDT and HTTP persistence paths.
 * Computes the exact persistence action from an immutable editor snapshot with
 * zero closure mutation or timer side effects.
 */
export function planLiveBlockCommit(input: LiveBlockCommitPlanInput): LiveBlockCommitPlan {
  if (input.mode === "insert" && !input.isBoundInsert && input.committedOnce) {
    return { kind: "noop", shouldDismiss: input.closeAfter };
  }
  const hasContent = input.rawMd.trim().length > 0 || input.totalAttachmentCount > 0;
  const explicitCommit =
    input.closeAfter
    || input.reason === "blur"
    || input.reason === "shortcut"
    || input.reason === "navigate";
  const allowUnchangedShortcut =
    input.reason === "shortcut"
    && (input.allowUnchangedShortcutCommit ?? (input.mode === "insert" && !input.isBoundInsert));
  const hasPendingShortcutCommands =
    input.reason === "shortcut"
    && diffBlockCommands(input.landedMarkdown, input.rawMd).hasDraftCommandChanges;
  const changed =
    (input.hasUserDocChange && input.rawMd.trim() !== input.baselineMarkdown.trim())
    || (input.initialDirty && input.hasUserDocChange)
    || allowUnchangedShortcut
    || hasPendingShortcutCommands
    || input.pendingAttachmentCount > 0;

  if (!hasContent) {
    if (
      (input.mode === "edit" || input.isBoundInsert)
      && input.canDeleteEmpty === true
      && (input.hasUserDocChange || input.initialDirty)
    ) {
      if (explicitCommit) {
        return { kind: "delete_empty", shouldCloseAfter: true };
      }
      return { kind: "hold", shouldDismiss: false };
    }
    // Formally proved invariant (`live_insert_empty_should_dismiss` in core-mbt):
    // an unbound new-conversation surface owns the whole page, so blurring or
    // pressing Mod+Enter while empty can never silently cancel it back into the
    // previous channel. Only explicit Escape / Back / navigation leaves.
    return {
      kind: "noop",
      shouldDismiss: liveInsertEmptyShouldDismiss(
        input.mode === "insert",
        input.isBoundInsert,
        Boolean(input.startsConversation),
        input.closeAfter,
      ),
    };
  }

  if (!changed) {
    // Never wipe or unmount a non-empty unbound insert draft merely because
    // focus moved away without editing it (e.g. clicking an existing block above).
    const preserveUnboundDraft =
      input.mode === "insert" && !input.isBoundInsert && hasContent && input.reason === "blur";
    return { kind: "noop", shouldDismiss: input.closeAfter && !preserveUnboundDraft };
  }

  const flushReason: BlockFlushReason = input.reason;
  const bareTriggerHold =
    input.reason !== "shortcut"
    && liveBlockPauseLanding("edit", input.landedMarkdown, input.rawMd) === null;
  const plan = bareTriggerHold
    ? { action: "hold" as const, diff: diffBlockCommands(input.landedMarkdown, input.rawMd) }
    : resolveBlockFlushPlan(flushReason, input.landedMarkdown, input.rawMd);

  if (plan.action === "reject_incomplete") {
    return {
      kind: "reject_incomplete",
      errorMessage: "Finish the command before it lands (↵), or press Esc to cancel.",
    };
  }
  if (plan.action === "hold") {
    const shouldDismiss =
      input.closeAfter && input.reason !== "blur" && (input.mode === "edit" || input.isBoundInsert);
    return { kind: "hold", shouldDismiss };
  }

  const holdsCommands = plan.holdsCommands;
  if (holdsCommands) {
    if (
      input.mode === "insert"
      && !input.isBoundInsert
      && (input.closeAfter || input.reason === "blur" || input.reason === "navigate")
    ) {
      return { kind: "hold", shouldDismiss: false };
    }
    if (input.pendingAttachmentCount === 0 && plan.body.trim() === input.baselineMarkdown.trim()) {
      const shouldDismiss =
        input.closeAfter && input.reason !== "blur" && (input.mode === "edit" || input.isBoundInsert);
      return { kind: "hold", shouldDismiss };
    }
  }

  const shouldCloseAfter = input.closeAfter && !(holdsCommands && input.reason === "blur");
  const landsInPlace = (input.reason === "shortcut" || input.reason === "blur") && !shouldCloseAfter;
  // Save uploads immediately. A media-only opening has no authored prose
  // for a first reply. The first caption character is a normal live edit.
  const mediaOnly = input.mode === "insert" && !input.isBoundInsert
    && input.pendingAttachmentCount > 0 && !stripMarkdownImages(plan.body).trim();
  const suppressAutoSummon =
    input.reason !== "shortcut" && input.isZeroAgentChannel && (mediaOnly || !plan.allowAutoSummon);
  return {
    kind: "commit",
    body: plan.body,
    holdsCommands,
    hasIncompleteCommands: plan.diff.hasIncomplete,
    shouldCloseAfter,
    landsInPlace,
    suppressAutoSummon,
    hasPendingShortcutCommands,
  };
}

export interface LiveBlockWriteLoop {
  readonly isInFlight: () => boolean;
  readonly hasQueued: () => boolean;
  readonly queuedShortcutBody: () => string | null;
  readonly hasQueuedClose: () => boolean;
  readonly clearQueued: () => void;
  readonly cancelAutoCommit: () => void;
  readonly scheduleAutoCommit: (commit: () => void) => void;
  readonly submit: (request: LiveBlockCommitRequest) => boolean;
  readonly stop: () => void;
}

export function createLiveBlockWriteLoop(options: {
  readonly execute: (request: LiveBlockCommitRequest) => boolean | Promise<void>;
  readonly onIdle: () => void;
  readonly onSettled?: () => void;
  readonly onQueuedShortcut?: () => void;
}): LiveBlockWriteLoop {
  let stopped = false;
  let inFlight = false;
  let queued: LiveBlockCommitRequest | null = null;
  // Finish this editor transaction before reading the document. A later
  // keystroke cannot postpone the write. Explicit commits and teardown can
  // still invalidate a queued callback before the microtask runs.
  let pending: (() => void) | null = null;
  const cancelAutoCommit = () => { pending = null; };
  const scheduleAutoCommit = (commit: () => void) => {
    if (stopped || pending) return;
    const run = () => {
      if (pending !== run) return;
      pending = null;
      commit();
    };
    pending = run;
    queueMicrotask(run);
  };

  const drainAsync = async (initialPromise: Promise<void>) => {
    inFlight = true;
    try {
      await initialPromise;
      while (!stopped && queued) {
        const next = queued;
        queued = null;
        cancelAutoCommit();
        const result = options.execute(next);
        if (result instanceof Promise) {
          await result;
        }
      }
    } catch {
      // Caller owns commit rollback/error reporting; keep the serial write loop healthy
      // and prevent unhandled promise rejections from stranding `inFlight`.
    } finally {
      inFlight = false;
    }
    if (stopped) {
      options.onSettled?.();
      return;
    }
    if (!queued) {
      options.onIdle();
    }
  };

  const submit = (request: LiveBlockCommitRequest): boolean => {
    if (stopped) return false;
    if (inFlight) {
      queued = coalesceLiveBlockCommitRequest(queued, request);
      if (request.reason === "shortcut") {
        options.onQueuedShortcut?.();
      }
      return false;
    }
    cancelAutoCommit();
    const result = options.execute(request);
    if (result === false) return false;
    if (result instanceof Promise) {
      void drainAsync(result);
      return true;
    }
    if (result && !stopped && !queued) {
      options.onIdle();
    }
    return result;
  };

  return {
    isInFlight: () => inFlight,
    hasQueued: () => queued !== null,
    queuedShortcutBody: () => queued?.shortcutBody ?? null,
    hasQueuedClose: () => Boolean(queued?.closeAfter),
    clearQueued: () => {
      queued = null;
    },
    cancelAutoCommit,
    scheduleAutoCommit,
    submit,
    stop: () => {
      stopped = true;
      queued = null;
      cancelAutoCommit();
    },
  };
}
