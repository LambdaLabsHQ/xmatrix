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
  canHandOverExplicitPreview,
  composerLaunchOptions,
  effectivePreviewTags,
  hasManualLaunchOverride,
  reconcileComposerOverrides,
  resolveComposerLaunchIntent,
  type ComposerLaunchIntent,
  type ComposerLaunchOptions,
  type ComposerLaunchOverrides,
} from "./composer-launch-preview";
import { createSentLaunchDecision, type SentLaunchDecision } from "./sent-launch-decision";

/** Short trailing coalesce only after a first result has already started/landed. */
const FOLLOW_UP_COALESCE_MS = 100;
const LAUNCH_PREVIEW_TIMEOUT_MS = 8_000;

interface PendingPreviewRequest {
  key: string;
  spaceId: string;
  token: string;
  scopeKey: string | undefined;
  mode: ComposerLaunchIntent["mode"];
  payload: SpaceLaunchPreviewRequest;
}

function requestLaunchPreview(
  spaceId: string,
  token: string,
  payload: SpaceLaunchPreviewRequest,
  signal: AbortSignal,
): Promise<SpaceLaunchPreviewResponse | null> {
  return xmatrixApiRequest<SpaceLaunchPreviewResponse>({
    url: WEB_PROXY_ROUTES.space_launch_preview(spaceId),
    method: "POST",
    token,
    body: payload,
    signal: AbortSignal.any([signal, AbortSignal.timeout(LAUNCH_PREVIEW_TIMEOUT_MS)]),
  }).catch(() => null);
}

export interface ComposerLaunchPreviewState {
  intent: ComposerLaunchIntent | null;
  preview: SpaceLaunchPreviewResponse | null;
  loading: boolean;
  overrides: ComposerLaunchOverrides;
  options: ComposerLaunchOptions;
  updateOverrides: (patch: Partial<ComposerLaunchOverrides>) => void;
  /**
   * Detaches an in-flight (or immediately started) Jev decision when the user
   * hits Send before the preview settles, so the outgoing message carries it
   * forward with zero restart and zero countdown wait.
   */
  handOver: (body: string) => SentLaunchDecision | null;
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
    settledKey: string | null;
  }>({ scope: scopeKey, mode: undefined, data: null, settledKey: null });
  const [inFlight, setInFlight] = useState(false);

  const inFlightRef = useRef<{
    key: string;
    body: string;
    tagsKey: string;
    controller: AbortController;
    promise: Promise<SpaceLaunchPreviewResponse | null>;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  const latestRef = useRef<PendingPreviewRequest | null>(null);
  const forceImmediateRef = useRef(false);
  const prevScopeRef = useRef(scopeKey);
  const mountedRef = useRef(true);

  const intent = useMemo(() => {
    if (!enabled) return null;
    return resolveComposerLaunchIntent({
      draft, startsConversation, isEmptyAutoConversation, hasChannelHistory,
    });
  }, [enabled, draft, startsConversation, isEmptyAutoConversation, hasChannelHistory]);

  const abortInFlight = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (inFlightRef.current) {
      inFlightRef.current.controller.abort();
      inFlightRef.current = null;
    }
  }, []);

  const clearState = useCallback(() => {
    abortInFlight();
    latestRef.current = null;
    setOverrides({});
    setPreviewState({ scope: scopeKey, mode: undefined, data: null, settledKey: null });
    setInFlight(false);
  }, [abortInFlight, scopeKey]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortInFlight();
    };
  }, [abortInFlight]);

  useEffect(() => {
    if (prevScopeRef.current === scopeKey) return;
    prevScopeRef.current = scopeKey;
    clearState();
  }, [scopeKey, clearState]);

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
  const settledKey = previewState.scope === scopeKey && previewState.mode === intent?.mode
    ? previewState.settledKey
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

  const pendingRequest = useMemo<PendingPreviewRequest | null>(() => {
    if (!enabled || !spaceId || !token || !intent || routableCount === 0) return null;
    if (intent.mode === "new-conversation" && overrides.disabled) return null;
    const payload: SpaceLaunchPreviewRequest = {
      body: intent.body,
      ...(channelId ? { channelId } : {}),
      ...(intent.askToStart ? { askToStart: true } : {}),
      ...(Object.keys(tags).length ? { tags } : {}),
    };
    return {
      key: JSON.stringify({ spaceId, scopeKey, mode: intent.mode, payload }),
      spaceId,
      token,
      scopeKey,
      mode: intent.mode,
      payload,
    };
  }, [enabled, spaceId, token, intent, routableCount, overrides.disabled, channelId, tags, scopeKey]);

  const dispatchRef = useRef<(req: PendingPreviewRequest) => void>(() => {});
  dispatchRef.current = (req: PendingPreviewRequest) => {
    if (!mountedRef.current) return;
    const controller = new AbortController();
    const promise = requestLaunchPreview(req.spaceId, req.token, req.payload, controller.signal);
    const entry = {
      key: req.key,
      body: req.payload.body,
      tagsKey: JSON.stringify(req.payload.tags ?? {}),
      controller,
      promise,
    };
    inFlightRef.current = entry;
    setInFlight(true);
    void promise.then((response) => {
      // Handed over to an outgoing message: composer state stops owning this run.
      if (inFlightRef.current !== entry) return;
      if (!mountedRef.current || controller.signal.aborted) return;
      inFlightRef.current = null;
      if (response) {
        setPreviewState({ scope: req.scopeKey, mode: req.mode, data: response, settledKey: req.key });
      } else {
        setPreviewState((current) => ({ ...current, settledKey: req.key }));
      }
      const next = latestRef.current;
      if (next && next.key !== req.key) {
        if (!response) {
          dispatchRef.current(next);
          return;
        }
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          const current = latestRef.current;
          if (current && current.key !== req.key && !inFlightRef.current) dispatchRef.current(current);
        }, FOLLOW_UP_COALESCE_MS);
      } else {
        setInFlight(false);
      }
    });
  };

  useEffect(() => {
    if (!pendingRequest) {
      latestRef.current = null;
      abortInFlight();
      setInFlight(false);
      return;
    }
    if (composingIme) return;
    latestRef.current = pendingRequest;
    if (settledKey === pendingRequest.key) return;

    const forceNow = forceImmediateRef.current;
    forceImmediateRef.current = false;

    if (forceNow) {
      abortInFlight();
      dispatchRef.current(pendingRequest);
      return;
    }

    // Do not abort an in-flight text evaluation while the user keeps typing:
    // let it return fast so results appear live, then follow up with the latest draft.
    if (inFlightRef.current) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    // Leading-edge 0ms fire when no preview has landed yet; tiny coalesce on subsequent edits.
    const delay = preview === null ? 0 : FOLLOW_UP_COALESCE_MS;
    if (delay === 0) {
      dispatchRef.current(pendingRequest);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      const current = latestRef.current;
      if (current && !inFlightRef.current) dispatchRef.current(current);
    }, delay);
  }, [pendingRequest, composingIme, settledKey, preview, abortInFlight]);

  const updateOverrides = useCallback((patch: Partial<ComposerLaunchOverrides>) => {
    forceImmediateRef.current = true;
    setOverrides(current => reconcileComposerOverrides(current, patch, registrations));
  }, [registrations]);

  // Shimmer immediately the instant the draft/pin changes until Jev settles it.
  const loading = Boolean(
    pendingRequest && !composingIme && (inFlight || settledKey !== pendingRequest.key),
  );

  const handOver = useCallback((body: string): SentLaunchDecision | null => {
    if (!enabled || !spaceId || !token || !intent || routableCount === 0) return null;
    if (overrides.disabled || hasManualLaunchOverride(overrides)) return null;
    const active = inFlightRef.current;
    const currentTagsKey = JSON.stringify(tags);
    if (intent.mode === "new-conversation") {
      const settledForSend = preview !== null && !(preview.decision === "conversation" && loading);
      if (settledForSend) return null;
    } else {
      // Explicit summon (`@claude …`, `@auto …`): continue an in-flight preview
      // when tags still match and either harness is pinned or `@auto` already
      // had prose; otherwise Hub routes directly with zero wait.
      if (preview !== null || !active || !canHandOverExplicitPreview({
        activeBody: active.body,
        activeTagsKey: active.tagsKey,
        body,
        tagsKey: currentTagsKey,
        hasFixedHarness: Boolean(tags.harness),
      })) return null;
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    latestRef.current = null;
    setInFlight(false);

    let request: Promise<SpaceLaunchPreviewResponse | null>;
    let abort: () => void;
    if (active && (active.body === body || intent.mode === "explicit-summon")) {
      // Detach the matching in-flight preview so unmount/reset never aborts it.
      inFlightRef.current = null;
      request = active.promise;
      abort = () => active.controller.abort();
    } else {
      if (active) {
        active.controller.abort();
        inFlightRef.current = null;
      }
      const controller = new AbortController();
      const payload: SpaceLaunchPreviewRequest = {
        body,
        ...(channelId ? { channelId } : {}),
        ...(intent.askToStart ? { askToStart: true } : {}),
        ...(Object.keys(tags).length ? { tags } : {}),
      };
      request = requestLaunchPreview(spaceId, token, payload, controller.signal);
      abort = () => controller.abort();
    }

    return createSentLaunchDecision({
      intent: { ...intent, body },
      registrations,
      targets,
      initialOverrides: overrides,
      request,
      abort,
    });
  }, [enabled, spaceId, token, intent, routableCount, overrides, preview, loading, channelId, tags, registrations, targets]);

  return {
    intent,
    preview,
    loading,
    overrides,
    options,
    updateOverrides,
    handOver,
    reset: clearState,
  };
}
