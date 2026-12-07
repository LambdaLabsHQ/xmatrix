"use client";

import { useEffect, useMemo, useState } from "react";
import { HUB_ROUTES, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { setBounded } from "../../lib/bounded-collection";
import {
  resolveCoEditBaselineBody,
  type ChannelBlockRevisionsPayload,
  type CoEditActorIdentity,
} from "./coedit-inline-trace";
import {
  READING_SELECTION_DURATION_MS,
  READING_SELECTION_FADE_MS,
  resolveReadingSelectionPhase,
  type CollaborativeSelectionRange,
} from "./collaborative-selection";

export interface ReadingFocusDescriptor {
  readonly actorId: string;
  readonly actorName: string;
  readonly color: string;
  readonly since: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}

export function useTransientReadingSelection(
  focus: ReadingFocusDescriptor | undefined,
  span: { readonly start: number; readonly end: number } | undefined,
): CollaborativeSelectionRange | undefined {
  const triggerKey = focus ? `${focus.actorId}:${focus.since}` : null;
  const [dwellState, setDwellState] = useState<{
    readonly key: string;
    readonly phase: "visible" | "fading" | "expired";
  } | null>(null);

  useEffect(() => {
    if (!triggerKey) return;
    const reducedMotion = typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startedAt = Date.now();
    const fadeDelay = Math.max(0, READING_SELECTION_DURATION_MS - READING_SELECTION_FADE_MS);
    const fadeTimer = reducedMotion
      ? null
      : window.setTimeout(() => {
          setDwellState({
            key: triggerKey,
            phase: resolveReadingSelectionPhase(Math.max(fadeDelay, Date.now() - startedAt), { reducedMotion }),
          });
        }, fadeDelay);
    const expireTimer = window.setTimeout(() => {
      setDwellState({
        key: triggerKey,
        phase: resolveReadingSelectionPhase(READING_SELECTION_DURATION_MS, { reducedMotion }),
      });
    }, READING_SELECTION_DURATION_MS);
    return () => {
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      window.clearTimeout(expireTimer);
    };
  }, [triggerKey]);

  return useMemo<CollaborativeSelectionRange | undefined>(() => {
    if (!focus || !triggerKey || !span) return undefined;
    const phase = dwellState?.key === triggerKey ? dwellState.phase : "visible";
    if (phase === "expired") return undefined;
    return {
      start: span.start,
      end: span.end,
      color: focus.color,
      actorId: focus.actorId,
      actorKind: "agent",
      label: focus.actorName,
      kind: "reading",
      ...(phase === "fading" ? { fading: true } : {}),
    };
  }, [dwellState, focus, span, triggerKey]);
}

export function useCoEditBaselineBody(
  enabled: boolean,
  cache: Map<string, string | null> | undefined,
  channelId: string | undefined,
  messageId: string | undefined,
  livePreviousBody: string | undefined,
  entityVersion: number | undefined,
  editedAt: string | undefined,
  editedBy: CoEditActorIdentity | undefined,
  currentBody: string,
  token: string | null,
): string | undefined {
  const cacheKey = enabled && channelId && messageId
    ? `${channelId}:${messageId}:${entityVersion ?? editedAt ?? ""}`
    : null;
  const cached = cacheKey && cache ? cache.get(cacheKey) : undefined;
  const [fetched, setFetched] = useState<{ readonly key: string; readonly body: string | null } | null>(null);

  useEffect(() => {
    if (!enabled || livePreviousBody || !cacheKey || !channelId || !messageId || !token) return;
    if (cache?.has(cacheKey)) return;
    let cancelled = false;
    void xmatrixHubRead<ChannelBlockRevisionsPayload>({
      hubPath: `${HUB_ROUTES.channel_message_revisions(channelId, messageId)}?limit=10`,
      webUrl: `${WEB_PROXY_ROUTES.channel_message_revisions(channelId, messageId)}?limit=10`,
      token,
    })
      .then((payload) => {
        if (cancelled) return;
        const resolved = resolveCoEditBaselineBody(payload, currentBody, editedBy);
        if (cache) setBounded(cache, cacheKey, resolved, 128);
        setFetched({ key: cacheKey, body: resolved });
      })
      .catch(() => {
        if (cancelled) return;
        if (cache) setBounded(cache, cacheKey, null, 128);
      });
    return () => {
      cancelled = true;
    };
  }, [cache, cacheKey, channelId, currentBody, editedBy, enabled, livePreviousBody, messageId, token]);

  if (!enabled) return undefined;
  if (typeof livePreviousBody === "string" && livePreviousBody !== currentBody) return livePreviousBody;
  if (typeof cached === "string" && cached !== currentBody) return cached;
  if (fetched && fetched.key === cacheKey && typeof fetched.body === "string" && fetched.body !== currentBody) {
    return fetched.body;
  }
  return undefined;
}
