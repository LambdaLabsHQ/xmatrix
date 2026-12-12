"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AgentInvocationSelection, SerializedSpace } from "@xmatrix/protocol";
import { ComposerInputAuthority } from "@/components/dashboard/composer-input";
import {
  composerSendDraft,
  invocationSelectionsEnvelope,
  isAgentBinding,
  selectComposerInvocation,
  selectComposerReference,
  updateComposerInvocationDraft,
  type ComposerInvocationDraft,
  type ComposerReferenceBinding,
} from "@/components/dashboard/composer-invocation-bindings";
import type { ComposerSendSnapshot } from "@/components/dashboard/workspace-shell-message-model";

export type AskCaptureInputProps = {
  space: SerializedSpace | null;
  token: string | null;
  panelPlacement: "above" | "below";
  draftSeed: string;
  draftSeedRevision: number;
  error: string | null;
  ariaLabel: string;
  sendTitle: string;
  sendIcon?: ReactNode;
  boxLead?: ReactNode;
  onEscape: () => void;
  onSend: (snapshot: ComposerSendSnapshot) => Promise<void> | void;
};

/**
 * A floating paper sheet for the selection and its conversation picker.
 * Built directly on the shared `ComposerInputAuthority` (ProseMirror + `@` / `[[` / `#`
 * completion). The picker and caret share the inline document’s 20px inset.
 */
export function AskCaptureInput({
  space,
  token,
  panelPlacement,
  draftSeed,
  draftSeedRevision,
  error,
  ariaLabel,
  sendTitle,
  sendIcon,
  boxLead,
  onEscape,
  onSend,
}: AskCaptureInputProps) {
  const [draft, setDraft] = useState(draftSeed);
  const [invocationDraft, setInvocationDraft] = useState<ComposerInvocationDraft | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const lastSeedRevisionRef = useRef(draftSeedRevision);

  useEffect(() => {
    if (lastSeedRevisionRef.current === draftSeedRevision) return;
    lastSeedRevisionRef.current = draftSeedRevision;
    setDraft(draftSeed);
    setInvocationDraft(undefined);
  }, [draftSeed, draftSeedRevision]);

  const handleDraftChange = useCallback((next: string) => {
    setDraft(next);
    setInvocationDraft((current) => updateComposerInvocationDraft(current, next));
  }, []);

  const handleInvocationSelect = useCallback((nextText: string, selected: AgentInvocationSelection, label?: string) => {
    setDraft(nextText);
    setInvocationDraft((current) => selectComposerInvocation(current, nextText, selected, label));
  }, []);

  const handleReferenceSelect = useCallback((nextText: string, selected: ComposerReferenceBinding) => {
    setDraft(nextText);
    setInvocationDraft((current) => selectComposerReference(current, nextText, selected));
  }, []);

  const referenceRanges = useMemo(
    () => (invocationDraft?.bindings ?? [])
      .filter((binding): binding is ComposerReferenceBinding => !isAgentBinding(binding))
      .map(({ start, end, text }) => ({ start, end, text })),
    [invocationDraft],
  );

  const rotatingHint = useMemo(
    () => ({ active: true, commands: false, channels: true }),
    [],
  );

  const canSend = draft.trim().length > 0 && !sending;

  const submit = useCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const prepared = composerSendDraft(invocationDraft, draft);
      const invocationSelections = prepared.selections.length > 0 && space?.id
        ? await invocationSelectionsEnvelope(prepared.body, prepared.selections, space.id)
        : undefined;
      await onSend({
        body: prepared.body,
        attachments: [],
        ...(invocationSelections ? { invocationSelections } : {}),
      });
    } finally {
      setSending(false);
    }
  }, [draft, invocationDraft, onSend, sending, space?.id]);

  return (
    <div className="flex w-full flex-col gap-1.5">
      {error ? (
        <p role="alert" className="rounded-xl bg-white/95 px-3 py-1.5 text-xs font-medium text-destructive shadow-sm">
          {error}
        </p>
      ) : null}
      <ComposerInputAuthority
        draftKey="extension-ask"
        paperBlock
        shellClassName="rounded-[12px] bg-[var(--app-panel-paper)] shadow-[0_4px_12px_rgba(32,24,16,0.12)]"
        boxClassName="rounded-[12px]! border-l-0! [&_.composer-input-row]:pl-5! [&_.composer-textarea]:pl-0! [&_.app-composer-hint]:ml-0"
        panelPlacement={panelPlacement}
        draft={draft}
        onDraftChange={handleDraftChange}
        onInvocationSelect={handleInvocationSelect}
        onReferenceSelect={handleReferenceSelect}
        referenceRanges={referenceRanges}
        channel={null}
        space={space}
        token={token}
        workspaces={[]}
        localContext={null}
        enabled
        instanceTargetScope="none"
        autoFocus
        sending={sending}
        canSend={canSend}
        onSend={() => void submit()}
        onEscape={onEscape}
        rotatingHint={rotatingHint}
        ariaLabel={ariaLabel}
        sendTitle={sendTitle}
        sendIcon={sendIcon}
        boxHeader={boxLead}
      />
    </div>
  );
}
