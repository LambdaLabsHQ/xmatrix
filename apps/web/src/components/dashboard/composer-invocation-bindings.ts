import { agentInvocationSelectionWireOk, digestCanonicalCloneCborV1, discussionHead,
  nonOperationalMentionRanges, parseAgentInvocationSelections, type AgentInvocationSelection,
  type AgentInvocationSelections, type DiscussionSource,
} from "@xmatrix/protocol";
import { UserFacingProblem } from "@/lib/user-facing-error";

export type ComposerAgentBinding = AgentInvocationSelection & { label?: string };
/** A picked channel or page shown by name in the draft; the message carries `reference` in its place. */
export type ComposerReferenceBinding = { start: number; end: number; text: string; reference: string };
export type ComposerInvocationBinding = ComposerAgentBinding | ComposerReferenceBinding;
export type ComposerInvocationDraft = { readonly body: string; readonly bindings: readonly ComposerInvocationBinding[] };

export function isAgentBinding(binding: ComposerInvocationBinding): binding is ComposerAgentBinding {
  return "target" in binding;
}

/** Track exact selected spans through edits. Editing a selected token drops its
 * selection: the text is then sent as written and resolved like any typed
 * mention, never bound to the target picked for the old text. */
export function updateComposerInvocationDraft(previous: ComposerInvocationDraft | undefined,
  body: string): ComposerInvocationDraft {
  if (!previous || !body) return { body, bindings: [] };
  if (previous.body === body) return { body, bindings: operationalBindings(body, previous.bindings.map((binding) => structuredClone(binding))) };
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
    // edit range, retaining either machine choice would guess the user's intent.
    if (ambiguous && original.start < end && original.end > ambiguousStart) return [];
    const binding = original;
    if (binding.end <= start) return [{ ...binding }];
    if (binding.start >= end) return [{ ...binding, start: binding.start + delta, end: binding.end + delta }];
    // An edit inside the span, even one that spells another Agent's label,
    // leaves only the written text.
    return [];
  });
  return { body, bindings: operationalBindings(body, bindings) };
}

/** Surrounding punctuation or Markdown can retire a pick without touching its
 * letters. Once retired, later edits must not resurrect that target. */
function operationalBindings<T extends ComposerInvocationBinding>(body: string, bindings: T[]): T[] {
  if (!bindings.some(isAgentBinding)) return bindings;
  const ranges = nonOperationalMentionRanges(body);
  return bindings.filter(binding => !isAgentBinding(binding) ||
    agentInvocationSelectionWireOk(body, binding, ranges));
}

/** Wire fields only: draft labels and any other client-only keys never enter the envelope. */
function wireAgentSelection(selection: AgentInvocationSelection): AgentInvocationSelection {
  return {
    start: selection.start,
    end: selection.end,
    text: selection.text,
    target: structuredClone(selection.target),
  };
}

function selectBinding(previous: ComposerInvocationDraft | undefined, body: string,
  selected: ComposerInvocationBinding): ComposerInvocationDraft {
  if (body.slice(selected.start, selected.end) !== selected.text) throw new Error("Selection does not match the draft");
  const next = updateComposerInvocationDraft(previous, body);
  return { body, bindings: operationalBindings(body,
    [...next.bindings.filter(binding => binding.end <= selected.start || binding.start >= selected.end),
      structuredClone(selected)].sort((a, b) => a.start - b.start)) };
}

export function selectComposerInvocation(previous: ComposerInvocationDraft | undefined,
  body: string, selected: AgentInvocationSelection, label?: string): ComposerInvocationDraft {
  return selectBinding(previous, body, { ...selected, ...(label ? { label } : {}) });
}

export function selectComposerReference(previous: ComposerInvocationDraft | undefined,
  body: string, selected: ComposerReferenceBinding): ComposerInvocationDraft {
  return selectBinding(previous, body, selected);
}

/**
 * The message as sent: each picked reference written as its id token, and the
 * Agent selections measured against that text, for the hash envelope.
 */
export function composerSendDraft(draft: ComposerInvocationDraft | undefined,
  body: string): { body: string; selections: AgentInvocationSelection[] } {
  const trimmed = draft && body === draft.body.trim()
    ? updateComposerInvocationDraft(updateComposerInvocationDraft(draft, draft.body.trimStart()), body)
    : updateComposerInvocationDraft(draft, body);
  let sent = "";
  let cursor = 0;
  const selections: AgentInvocationSelection[] = [];
  for (const binding of trimmed.bindings) {
    if (binding.start < cursor || body.slice(binding.start, binding.end) !== binding.text) continue;
    sent += body.slice(cursor, binding.start);
    cursor = binding.end;
    if (isAgentBinding(binding)) {
      selections.push({ start: sent.length, end: sent.length + binding.text.length, text: binding.text,
        target: structuredClone(binding.target) });
      sent += binding.text;
    } else sent += binding.reference;
  }
  const sentBody = sent + body.slice(cursor);
  return { body: sentBody, selections: operationalBindings(sentBody, selections) };
}

/** The envelope a message carries for its picked Agents, bound to the exact text sent; none without picks. */
export async function invocationSelectionsEnvelope(body: string, selections: readonly AgentInvocationSelection[],
  spaceId: string): Promise<AgentInvocationSelections | undefined> {
  if (!selections.length) return undefined;
  const ranges = nonOperationalMentionRanges(body);
  const wire = selections.map(wireAgentSelection).filter((selection) =>
    agentInvocationSelectionWireOk(body, selection, ranges));
  // An explicit pick that no longer matches the body is a precondition the person
  // can fix (clear or re-pick), not a browser defect for Sentry (WEB-16).
  if (!wire.length || wire.length !== selections.length) {
    throw new UserFacingProblem(
      "That @ mention pick is no longer valid. Clear it or pick the Agent again before sending.",
      true,
    );
  }
  const sourceBodyHash = await digestCanonicalCloneCborV1(body);
  try {
    return parseAgentInvocationSelections({ schemaVersion: 1, sourceRevision: 1, sourceBodyHash,
      selections: wire }, { spaceId, body, bodyHash: sourceBodyHash, revision: 1 });
  } catch {
    throw new UserFacingProblem(
      "That @ mention pick is no longer valid. Clear it or pick the Agent again before sending.",
      true,
    );
  }
}

/**
 * Prepends a quoted passage head to `body` while preserving explicit `@`
 * agent invocation selections. If shifting offsets fails (for example, an
 * oversized quote exceeding the 64 KiB body limit or unexpected syntax),
 * retries with a shortened quote and finally falls back to the unquoted body
 * rather than silently dropping the user's explicit `@` mention target.
 */
export async function prependQuotePreservingInvocations(
  body: string,
  picked: AgentInvocationSelections | undefined,
  quote: { text: string; label: string; href: string },
  spaceId: string | null | undefined,
): Promise<{ body: string; invocationSelections?: AgentInvocationSelections }> {
  const source: DiscussionSource = { label: quote.label, href: quote.href };
  const tryWithQuote = async (text: string) => {
    const head = discussionHead(text || quote.label, source);
    const nextBody = `${head}${body}`;
    if (!picked?.selections.length) return { body: nextBody };
    if (!spaceId) return null;
    try {
      const shifted = await invocationSelectionsEnvelope(
        nextBody,
        picked.selections.map((sel) => ({
          ...sel,
          start: sel.start + head.length,
          end: sel.end + head.length,
        })),
        spaceId,
      );
      if (shifted && shifted.selections.length === picked.selections.length) {
        return { body: nextBody, invocationSelections: shifted };
      }
    } catch {
      // Retry with a shorter quote or preserve original body + selections below.
    }
    return null;
  };

  const full = await tryWithQuote(quote.text);
  if (full) return full;

  // Retry once with a bounded quote excerpt in case the full passage pushed body over 64 KiB.
  if (quote.text.length > 400) {
    const shortened = await tryWithQuote(`${quote.text.slice(0, 400).trimEnd()}…`);
    if (shortened) return shortened;
  }

  // Never silently drop either the quoted passage or the explicit @ mention target.
  if (picked?.selections.length) {
    throw new UserFacingProblem("Couldn't attach the selected quote with your @ mention — shorten the selection or clear it before sending.", true);
  }
  return { body: `${discussionHead(quote.text || quote.label, source)}${body}` };
}
