"use client";

import { useCallback, useMemo, useRef } from "react";

/**
 * Opening rows can mount in detached hosts before joining the timeline.
 * Resolve the trigger's own theme root when Base UI opens the portal.
 */
export function useAppPortalContainer() {
  const trigger = useRef<HTMLElement | null>(null);
  const triggerRef = useCallback((element: HTMLElement | null) => {
    trigger.current = element;
  }, []);
  const container = useMemo(() => ({
    get current() {
      return trigger.current?.closest<HTMLElement>(".xmatrix-app") ?? null;
    },
  }), []);
  return { triggerRef, container };
}
