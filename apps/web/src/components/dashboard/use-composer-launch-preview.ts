"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  WEB_PROXY_ROUTES,
  type AgentRegistrationSummary,
  type SpaceLaunchPreviewRequest,
  type SpaceLaunchPreviewResponse,
  type SpaceLaunchTargetsResponse,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import {
  composerLaunchOptions,
  effectivePreviewTags,
  reconcileComposerOverrides,
  resolveComposerLaunchIntent,
  type ComposerLaunchIntent,
  type ComposerLaunchOptions,
  type ComposerLaunchOverrides,
} from "./composer-launch-preview";

const TYPING_DEBOUNCE_MS = 250;

export interface ComposerLaunchPreviewState {
  intent: ComposerLaunchIntent | null;
  preview: SpaceLaunchPreviewResponse | null;
  loading: boolean;
  overrides: ComposerLaunchOverrides;
  options: ComposerLaunchOptions;
  updateOverrides: (patch: Partial<ComposerLaunchOverrides>) => void;
  reset: () => void;
}

export function useComposerLaunchPreview(input: {
  draft: string;
  spaceId: string | undefined;
  channelId: string | undefined;
  token: string | null;
  enabled: boolean;
  startsConversation: boolean;
  isEmptyAutoConversation?: boolean;
  hasChannelHistory?: boolean;
  composingIme?: boolean;
  registrations: readonly AgentRegistrationSummary[];
  targets: SpaceLaunchTargetsResponse | undefined;
  scopeKey: string | undefined;
}): ComposerLaunchPreviewState {
  const {
    draft, spaceId, channelId, token, enabled, startsConversation,
    isEmptyAutoConversation = false, hasChannelHistory = false,
    composingIme = false, registrations, targets, scopeKey,
  } = input;

  const [overrides, setOverrides] = useState<ComposerLaunchOverrides>({});
  const [previewState, setPreviewState] = useState<{
    scope: string | undefined;
    mode: string | undefined;
    data: SpaceLaunchPreviewResponse | null;
  }>({ scope: scopeKey, mode: undefined, data: null });
  const [loading, setLoading] = useState(false);

  // An override change (clicking a dropdown) re-evaluates immediately; text
  // edits debounce briefly so keystrokes stay snappy without spamming Jev.
  const immediateRef = useRef(false);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const prevScopeRef = useRef(scopeKey);

  const intent = useMemo(() => {
    if (!enabled) return null;
    return resolveComposerLaunchIntent({
      draft, startsConversation, isEmptyAutoConversation, hasChannelHistory,
    });
  }, [enabled, draft, startsConversation, isEmptyAutoConversation, hasChannelHistory]);

  const clearState = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setOverrides({});
    setPreviewState({ scope: scopeKey, mode: undefined, data: null });
    setLoading(false);
  }, [scopeKey]);

  useEffect(() => {
    if (prevScopeRef.current === scopeKey) return;
    prevScopeRef.current = scopeKey;
    clearState();
  }, [scopeKey, clearState]);

  // Clearing the draft resets author pins so the next message starts fresh.
  useEffect(() => {
    if (draft.trim().length > 0) return;
    clearState();
  }, [draft, clearState]);

  const routableCount = useMemo(
    () => registrations.filter(reg => reg.state === "enabled" && reg.routingReady).length,
    [registrations],
  );

  const tags = useMemo(
    () => (intent ? effectivePreviewTags(intent.writtenTags, overrides) : {}),
    [intent, overrides],
  );

  const preview = previewState.scope === scopeKey && previewState.mode === intent?.mode
    ? previewState.data
    : null;

  const effectiveForOptions = useMemo(() => {
    const selected = preview?.decision === "summon" ? preview.selection : undefined;
    return {
      harness: overrides.harness ?? intent?.writtenTags.harness ?? selected?.harness,
      machine: overrides.machine ?? intent?.writtenTags.machine ?? (selected ? (selected.machineName || selected.machineId) : undefined),
      model: overrides.model !== undefined
        ? (overrides.model || undefined)
        : (intent?.writtenTags.model ?? selected?.model ?? selected?.defaultModel),
    };
  }, [overrides, intent, preview]);

  const options = useMemo(
    () => composerLaunchOptions(registrations, targets, effectiveForOptions),
    [registrations, targets, effectiveForOptions],
  );

  const requestKey = useMemo(() => {
    if (!enabled || !spaceId || !token || !intent || routableCount === 0) return null;
    if (intent.mode === "new-conversation" && overrides.disabled) return null;
    return JSON.stringify({
      spaceId,
      channelId: channelId ?? null,
      body: intent.body,
      askToStart: intent.askToStart,
      tags,
    });
  }, [enabled, spaceId, token, intent, routableCount, overrides.disabled, channelId, tags]);

  useEffect(() => {
    if (!requestKey || !spaceId || !token || !intent) {
      setLoading(false);
      return;
    }
    if (composingIme) return;
    if (lastFetchedKeyRef.current === requestKey) return;

    const controller = new AbortController();
    const delay = immediateRef.current ? 0 : TYPING_DEBOUNCE_MS;
    immediateRef.current = false;

    const timer = window.setTimeout(() => {
      setLoading(true);
      const payload: SpaceLaunchPreviewRequest = {
        body: intent.body,
        ...(channelId ? { channelId } : {}),
        ...(intent.askToStart ? { askToStart: true } : {}),
        ...(Object.keys(tags).length ? { tags } : {}),
      };
      void xmatrixApiRequest<SpaceLaunchPreviewResponse>({
        url: WEB_PROXY_ROUTES.space_launch_preview(spaceId),
        method: "POST",
        token,
        body: payload,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
      }).then((response) => {
        if (controller.signal.aborted) return;
        lastFetchedKeyRef.current = requestKey;
        setPreviewState({ scope: scopeKey, mode: intent.mode, data: response });
        setLoading(false);
      }).catch(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
      });
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [requestKey, spaceId, token, intent, channelId, tags, composingIme, scopeKey]);

  const updateOverrides = useCallback((patch: Partial<ComposerLaunchOverrides>) => {
    immediateRef.current = true;
    lastFetchedKeyRef.current = null;
    setOverrides(current => reconcileComposerOverrides(current, patch, registrations));
  }, [registrations]);

  return {
    intent,
    preview,
    loading,
    overrides,
    options,
    updateOverrides,
    reset: clearState,
  };
}
