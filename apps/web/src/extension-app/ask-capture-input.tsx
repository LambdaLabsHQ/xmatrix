"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { SerializedSpace } from "@xmatrix/protocol";
import { ComposerInputAuthority } from "@/components/dashboard/composer-input";
import {
  composerSendDraft,
  selectComposerReference,
  updateComposerInvocationDraft,
  type ComposerInvocationDraft,
  type ComposerReferenceBinding,
} from "@/components/dashboard/composer-invocation-bindings";
import { ErrorSlip } from "@/components/ui/error-notice";
import type { ComposerSendSnapshot } from "@/components/dashboard/workspace-shell-message-model";

export type AskCaptureInputProps = {
  space: SerializedSpace | null;
  token: string | null;
  panelPlacement: "above" | "below";
  draftSeed: string;
  draftSeedRevision: number;
  error: string | null;
  errorAction?: ReactNode;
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
  errorAction,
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

  const handleReferenceSelect = useCallback((nextText: string, selected: ComposerReferenceBinding) => {
    setDraft(nextText);
    setInvocationDraft((current) => selectComposerReference(current, nextText, selected));
  }, []);

  const referenceRanges = useMemo(
    () => (invocationDraft?.bindings ?? []).map(({ start, end, text }) => ({ start, end, text })),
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
      await onSend({
        body: prepared.body,
        attachments: [],
      });
    } finally {
      setSending(false);
    }
  }, [draft, invocationDraft, onSend, sending]);

  return (
    <div className="flex w-full flex-col gap-1.5">
      {error ? (
        <div data-ask-interactive="true">
          <ErrorSlip message={error} density="compact" actions={errorAction} />
        </div>
      ) : null}
      <ComposerInputAuthority
        draftKey="extension-ask"
        paperBlock
        shellClassName="rounded-[12px] bg-[var(--app-panel-paper)] shadow-[0_4px_12px_rgba(32,24,16,0.12)]"
        boxClassName="rounded-[12px]! border-l-0! [&_.composer-input-row]:pl-5! [&_.composer-textarea]:pl-0! [&_.app-composer-hint]:ml-0"
        panelPlacement={panelPlacement}
        draft={draft}
        onDraftChange={handleDraftChange}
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
