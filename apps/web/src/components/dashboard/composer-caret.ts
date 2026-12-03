import { isImeKeyDown } from "../../lib/ime-keydown";

export const EMPTY_COMPOSER_PASTE_SENTINEL = "\u200B";

export type ComposerSelectionRange = {
  start: number;
  end: number;
};

/** What a scheduled selection moves: the composer's field, or a textarea. */
export type ComposerSelectionTarget = {
  value: string;
  focus(options?: FocusOptions): void;
  setSelectionRange(start: number, end: number): void;
};

/**
 * Move a field's selection on the next paint only while the exact DOM node
 * and controlled value that requested the move are still current. This keeps
 * an old completion/paste callback from pulling the caret behind text entered
 * during the intervening frame.
 */
export function scheduleTextareaSelection(
  resolveTextarea: () => ComposerSelectionTarget | null,
  expectedValue: string,
  selection: ComposerSelectionRange,
  focusOptions?: FocusOptions
): number {
  const scheduledTextarea = resolveTextarea();
  return window.requestAnimationFrame(() => {
    const textarea = resolveTextarea();
    if (!scheduledTextarea || textarea !== scheduledTextarea || textarea.value !== expectedValue) return;
    textarea.focus(focusOptions);
    textarea.setSelectionRange(selection.start, selection.end);
  });
}

export function stripEmptyPasteSentinel(value: string): string {
  return value.replaceAll(EMPTY_COMPOSER_PASTE_SENTINEL, "");
}

export function composerDraftCursor(value: string, selectionStart: number | null): number {
  const boundedSelection = Math.max(0, Math.min(selectionStart ?? 0, value.length));
  return stripEmptyPasteSentinel(value.slice(0, boundedSelection)).length;
}

export function isComposerImeBeforeInput(input: {
  inputType?: string | null;
  isComposing?: boolean;
}): boolean {
  return Boolean(input.isComposing) || input.inputType === "insertCompositionText";
}

/**
 * Whether the mention/launch-target list owns this keydown. It must not take an
 * IME keystroke: accepting a candidate on the Enter that commits composition
 * runs both, and the text the IME then commits lands after the mention the
 * completion just inserted, leaving drafts like `@agent:claude`.
 */
export function composerCompletionHandlesKeyDown(input: {
  isComposing?: boolean;
  keyCode?: number;
  open: boolean;
  optionCount: number;
}): boolean {
  if (isImeKeyDown(input)) return false;
  if (!input.open) return false;
  return input.optionCount > 0;
}

export function emptyPasteAnchorSelection(draftLength: number): ComposerSelectionRange {
  return draftLength > 0 ? { start: draftLength, end: draftLength } : { start: 0, end: 0 };
}

export function composerPointerFocusSelection(input: {
  draftLength: number;
  textareaValueLength: number;
}): ComposerSelectionRange {
  const cursor = input.draftLength === 0 ? 0 : input.textareaValueLength;
  return { start: cursor, end: cursor };
}

/**
 * Presentation-only dismissal token for composer completion.
 *
 * Scoped to the active summon continuation or trigger start rather than the
 * full draft string so pressing Escape stays dismissed while the author keeps
 * typing prose after `@agent ` (or finishes typing a dismissed `@query`), yet
 * automatically clears once they leave that token or start a fresh trigger.
 */
export type DismissedCompletion =
  | { readonly kind: "summon"; readonly start: number; readonly text: string }
  | { readonly kind: "trigger"; readonly triggerKind: "mention" | "slash" | "reference"; readonly start: number };

export interface CompletionDismissalContext {
  readonly slashStart: number | null;
  readonly referenceStart: number | null;
  readonly mentionStart: number | null;
  readonly summonContinuation: { readonly start: number; readonly text: string } | null;
}

export function captureDismissedCompletion(context: CompletionDismissalContext): DismissedCompletion | null {
  if (context.slashStart !== null) {
    return { kind: "trigger", triggerKind: "slash", start: context.slashStart };
  }
  if (context.referenceStart !== null) {
    return { kind: "trigger", triggerKind: "reference", start: context.referenceStart };
  }
  if (context.summonContinuation) {
    return { kind: "summon", start: context.summonContinuation.start, text: context.summonContinuation.text };
  }
  if (context.mentionStart !== null) {
    return { kind: "trigger", triggerKind: "mention", start: context.mentionStart };
  }
  return null;
}

export function isCompletionDismissed(
  dismissed: DismissedCompletion | null,
  context: CompletionDismissalContext,
): boolean {
  if (!dismissed) return false;
  if (dismissed.kind === "summon") {
    return Boolean(
      context.slashStart === null
      && context.referenceStart === null
      && context.summonContinuation
      && context.summonContinuation.start === dismissed.start
      && context.summonContinuation.text === dismissed.text,
    );
  }
  if (dismissed.triggerKind === "slash") {
    return context.slashStart === dismissed.start;
  }
  if (dismissed.triggerKind === "reference") {
    return context.slashStart === null && context.referenceStart === dismissed.start;
  }
  return (
    context.slashStart === null
    && context.referenceStart === null
    && context.summonContinuation === null
    && context.mentionStart === dismissed.start
  );
}
