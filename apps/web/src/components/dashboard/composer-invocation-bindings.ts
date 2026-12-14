/** A picked channel or page shown by name in the draft; the message carries `reference` in its place. */
export type ComposerReferenceBinding = { start: number; end: number; text: string; reference: string };
export type ComposerInvocationBinding = ComposerReferenceBinding;
export type ComposerInvocationDraft = { readonly body: string; readonly bindings: readonly ComposerReferenceBinding[] };

/** Track exact selected reference spans through edits. Editing a selected token
 * drops its reference binding: the text is then sent as written. */
export function updateComposerInvocationDraft(previous: ComposerInvocationDraft | undefined,
  body: string): ComposerInvocationDraft {
  if (!previous || !body) return { body, bindings: [] };
  if (previous.body === body) return { body, bindings: previous.bindings.map((binding) => structuredClone(binding)) };
  const before = previous.body;
  let start = 0, end = before.length, nextEnd = body.length;
  while (start < end && start < nextEnd && before[start] === body[start]) start++;
  while (end > start && nextEnd > start && before[end - 1] === body[nextEnd - 1]) { end--; nextEnd--; }
  const delta = nextEnd - end;
  let sharedSuffix = 0;
  while (sharedSuffix < Math.min(before.length, body.length) &&
    before[before.length - sharedSuffix - 1] === body[body.length - sharedSuffix - 1]) sharedSuffix++;
  const ambiguousStart = Math.min(before.length, body.length) - sharedSuffix;
  const ambiguous = start > ambiguousStart;
  const bindings = previous.bindings.flatMap(original => {
    // Identical repeated text admits multiple edit alignments. Without an exact
    // edit range, retaining either choice would guess the user's intent.
    if (ambiguous && original.start < end && original.end > ambiguousStart) return [];
    const binding = original;
    if (binding.end <= start) return [{ ...binding }];
    if (binding.start >= end) return [{ ...binding, start: binding.start + delta, end: binding.end + delta }];
    return [];
  });
  return { body, bindings };
}

export function selectComposerReference(previous: ComposerInvocationDraft | undefined,
  body: string, selected: ComposerReferenceBinding): ComposerInvocationDraft {
  if (body.slice(selected.start, selected.end) !== selected.text) throw new Error("Selection does not match the draft");
  const next = updateComposerInvocationDraft(previous, body);
  return {
    body,
    bindings: [
      ...next.bindings.filter(binding => binding.end <= selected.start || binding.start >= selected.end),
      structuredClone(selected),
    ].sort((a, b) => a.start - b.start),
  };
}

/** The message as sent: each picked channel/page reference written as its canonical id token. */
export function composerSendDraft(draft: ComposerInvocationDraft | undefined,
  body: string): { body: string } {
  const trimmed = draft && body === draft.body.trim()
    ? updateComposerInvocationDraft(updateComposerInvocationDraft(draft, draft.body.trimStart()), body)
    : updateComposerInvocationDraft(draft, body);
  let sent = "";
  let cursor = 0;
  for (const binding of trimmed.bindings) {
    if (binding.start < cursor || body.slice(binding.start, binding.end) !== binding.text) continue;
    sent += body.slice(cursor, binding.start);
    cursor = binding.end;
    sent += binding.reference;
  }
  return { body: sent + body.slice(cursor) };
}
