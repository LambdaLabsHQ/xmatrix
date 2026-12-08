"use client";

import { useEffect, useId, useState } from "react";
import { Check, Mic } from "lucide-react";

import {
  CenteredDialogShell,
  DialogButton,
  DialogInset,
  DialogPanelFooter,
  DialogPanelHeader,
} from "@/components/dashboard/centered-dialog-shell";
import { useCodexVoiceCatalog } from "@/components/dashboard/codex-voice-setting";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import {
  formatCodexVoiceLabel,
  resolveInitialVoiceSelection,
} from "./codex-voice-protocol";

/**
 * First-time Codex Voice picker: shown once when an account has no saved voice
 * preference yet, preselecting the default voice reported by the user's online
 * Codex machine and starting the call directly on confirmation.
 */
export function CodexVoiceFirstRunDialog({
  open,
  userId,
  token,
  spaceId,
  machineId,
  machineName,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  userId: string | null;
  token: string | null;
  spaceId: string;
  machineId: string | null;
  machineName: string;
  onCancel: () => void;
  onConfirm: (voice: string | null) => void;
}) {
  const titleId = useId();
  const catalogQuery = useCodexVoiceCatalog({
    userId,
    token,
    spaceId,
    machineId,
    machineName,
    enabled: open,
  });

  const voices = catalogQuery.data?.voices ?? null;
  const defaultVoice = catalogQuery.data?.defaultVoice;
  const initialVoice = resolveInitialVoiceSelection({ voices, defaultVoice });
  const [selectedVoice, setSelectedVoice] = useState<string | null>(initialVoice);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelectedVoice(null);
      setSubmitting(false);
      return;
    }
    if (selectedVoice === null && initialVoice !== null) {
      setSelectedVoice(initialVoice);
    }
  }, [initialVoice, open, selectedVoice]);

  const activeVoice = selectedVoice ?? initialVoice;
  const catalogError = catalogQuery.isError
    ? userErrorMessage(catalogQuery.error, "Couldn't load Codex voices")
    : null;

  return (
    <CenteredDialogShell
      open={open}
      busy={false}
      labelledBy={titleId}
      onCancel={onCancel}
      panelClassName="max-w-sm"
    >
      <DialogPanelHeader
        labelledBy={titleId}
        title="Choose your Codex Voice"
        subtitle={machineName}
        description="Preselected for future calls across your devices. You can change it anytime in Settings → Voice."
      />
      <div className="px-5 py-4" data-testid="codex-voice-first-run-dialog">
        {catalogQuery.isPending ? (
          <DialogInset
            aria-busy="true"
            aria-label={`Loading available voices from ${machineName}`}
            className="space-y-1 p-1.5"
          >
            {["w-24", "w-32", "w-20"].map((width, index) => (
              <div key={index} className="flex items-center justify-between rounded-xl px-2.5 py-2">
                <span className={cn("app-skeleton-bar h-3.5", width)} />
                {index === 0 && <span className="app-skeleton-bar h-3 w-11" />}
              </div>
            ))}
          </DialogInset>
        ) : voices && voices.length > 0 ? (
          <DialogInset
            role="radiogroup"
            aria-label="Codex Voice"
            className="max-h-64 space-y-0.5 overflow-y-auto p-1"
          >
            {voices.map((voice) => {
              const checked = activeVoice === voice;
              return (
                <button
                  key={voice}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  data-voice={voice}
                  onClick={() => setSelectedVoice(voice)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                    checked
                      ? "bg-muted font-extrabold text-foreground"
                      : "font-semibold text-foreground/90 hover:bg-muted/60",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{formatCodexVoiceLabel(voice)}</span>
                  {voice === defaultVoice && (
                    <span className="shrink-0 text-xs font-medium text-muted-foreground">Default</span>
                  )}
                  <Check className={cn("size-4 shrink-0", !checked && "opacity-0")} aria-hidden="true" />
                </button>
              );
            })}
          </DialogInset>
        ) : (
          <DialogInset className="space-y-1 text-muted-foreground">
            <p>{catalogError ?? `${machineName} did not report any selectable voices.`}</p>
            <p className="text-xs">You can still start now with Codex&apos;s default voice.</p>
          </DialogInset>
        )}
      </div>
      <DialogPanelFooter>
        <DialogButton onClick={onCancel}>Cancel</DialogButton>
        <DialogButton
          tone="primary"
          icon={Mic}
          disabled={catalogQuery.isPending || submitting}
          onClick={() => {
            if (submitting) return;
            setSubmitting(true);
            onConfirm(voices && voices.length > 0 ? activeVoice : null);
          }}
        >
          Start voice
        </DialogButton>
      </DialogPanelFooter>
    </CenteredDialogShell>
  );
}
