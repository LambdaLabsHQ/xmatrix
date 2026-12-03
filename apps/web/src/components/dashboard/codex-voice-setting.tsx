"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import type { CodexVoicePreference } from "@xmatrix/protocol";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { GlassSelect } from "@/components/ui/glass-select";
import {
  fetchCodexVoiceCatalog,
  fetchCodexVoicePreference,
  fetchCodexVoiceStatus,
  saveCodexVoicePreference,
} from "@/components/voice/codex-voice-client";
import {
  buildCodexVoiceOptions,
  formatCodexVoiceLabel,
} from "@/components/voice/codex-voice-protocol";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { ToolDetailSection, ToolSettingRow } from "./tool-split";

/** What Settings says about the preselected Codex voice in its section list. */
export function codexVoiceSummary(voice: string | null | undefined): string {
  return voice ? formatCodexVoiceLabel(voice) : "Default";
}

export function codexVoicePreferenceQueryKey(userId: string) {
  return xmatrixQueryKeys.domain({ userId }, "codex-voice-preference");
}

/** Reads the signed-in account's preselected Codex live voice. */
export function useCodexVoicePreference(userId: string | null | undefined, token: string | null | undefined) {
  return useQuery({
    queryKey: codexVoicePreferenceQueryKey(userId ?? ""),
    queryFn: ({ signal }) => fetchCodexVoicePreference(token!, signal),
    enabled: Boolean(userId && token),
    staleTime: 60_000,
  });
}

/** Reads the native voice list from the caller's online Codex machine. */
export function useCodexVoiceCatalog(input: {
  userId: string | null | undefined;
  token: string | null | undefined;
  spaceId: string | null | undefined;
  machineId: string | null | undefined;
  machineName?: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: input.userId ?? "" }, "codex-voice-catalog", [
      input.spaceId ?? "",
      input.machineId ?? "",
    ]),
    queryFn: ({ signal }) =>
      fetchCodexVoiceCatalog(input.spaceId!, input.token!, input.machineId!, input.machineName, signal),
    enabled: Boolean(input.enabled !== false && input.userId && input.token && input.spaceId && input.machineId),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Saves the signed-in account's preselected Codex live voice and updates cached queries. */
export function useSaveCodexVoicePreference(userId: string | null | undefined, token: string | null | undefined) {
  const queryClient = useQueryClient();
  const preferenceKey = codexVoicePreferenceQueryKey(userId ?? "");
  return useMutation({
    mutationKey: [...preferenceKey, "write"],
    mutationFn: (voice: string | null) => saveCodexVoicePreference(token!, voice),
    onSuccess: (saved: CodexVoicePreference) => {
      if (userId) {
        queryClient.setQueryData<CodexVoicePreference>(preferenceKey, saved);
      }
    },
  });
}

/** Settings → Voice: inspect Codex Voice readiness and preselect the voice for new calls. */
export function CodexVoiceSetting({
  userId,
  token,
  spaceId,
}: {
  userId: string;
  token: string | null;
  spaceId: string | null;
}) {
  const preferenceQuery = useCodexVoicePreference(userId, token);

  const statusQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId }, "codex-voice-status", [spaceId ?? ""]),
    queryFn: ({ signal }) => fetchCodexVoiceStatus(spaceId!, token!, signal),
    enabled: Boolean(token && spaceId),
    staleTime: 30_000,
  });

  const availability = statusQuery.data;
  const availableMachineId = availability?.available ? availability.machineId : null;
  const availableMachineName = availability?.available ? availability.machineName : undefined;

  const catalogQuery = useCodexVoiceCatalog({
    userId,
    token,
    spaceId,
    machineId: availableMachineId,
    machineName: availableMachineName,
  });

  const saveMutation = useSaveCodexVoicePreference(userId, token);

  const preferredVoice = preferenceQuery.data?.voice ?? null;
  const voices = catalogQuery.data?.voices ?? null;
  const defaultVoice = catalogQuery.data?.defaultVoice;
  const options = buildCodexVoiceOptions({ voices, defaultVoice, preferredVoice });

  const refreshing = statusQuery.isFetching || catalogQuery.isFetching;
  const canSelect = Boolean(token) && !saveMutation.isPending && options.length > 1;

  const statusLine = !spaceId
    ? "Open a Space to load available voices from your online Codex machine."
    : statusQuery.isPending
      ? "Checking your Codex machine…"
      : availability && !availability.available
        ? availability.message
        : catalogQuery.isPending
          ? `Loading available voices from ${availableMachineName ?? "your Codex machine"}…`
          : catalogQuery.isError
            ? userErrorMessage(catalogQuery.error, "Couldn't load Codex voices")
            : voices && voices.length === 0
              ? `${availableMachineName ?? "Your Codex machine"} did not report any selectable voices.`
              : availability?.available
                ? `Using ${availability.machineName}. Changes apply the next time you start Codex Voice.`
                : null;

  const errorMessage = saveMutation.isError
    ? userErrorMessage(saveMutation.error, "Couldn't save the setting")
    : preferenceQuery.isError
      ? userErrorMessage(preferenceQuery.error, "Couldn't load Codex voices")
      : null;

  function handleRefresh() {
    void preferenceQuery.refetch();
    if (spaceId) {
      void statusQuery.refetch().then((next) => {
        if (next.data?.available) void catalogQuery.refetch();
      });
    }
  }

  return (
    <ToolDetailSection
      title="Codex Voice"
      action={
        <button
          type="button"
          onClick={handleRefresh}
          disabled={!token || refreshing}
          className={actionClass({ variant: "quiet", size: "sm" })}
        >
          <AnimatedIcon icon={RefreshCw} className={cn("size-3.5", refreshing && "animate-spin")} />
          Refresh
        </button>
      }
    >
      <ToolSettingRow
        title="Voice"
        description={
          <>
            Preselect the voice used when you start a Codex Voice call on any device.
            {statusLine ? <span className="mt-1 block">{statusLine}</span> : null}
            {errorMessage ? <span className="mt-1 block font-medium text-destructive">{errorMessage}</span> : null}
          </>
        }
        below={
          <div className="max-w-xs" data-testid="codex-voice-setting">
            <GlassSelect
              aria-label="Codex Voice"
              value={preferredVoice ?? ""}
              options={options}
              disabled={!canSelect}
              onChange={(nextValue) => {
                const nextVoice = nextValue === "" ? null : nextValue;
                if (nextVoice === preferredVoice) return;
                saveMutation.mutate(nextVoice);
              }}
            />
          </div>
        }
      />
    </ToolDetailSection>
  );
}
