"use client";

import { useEffect, type RefObject } from "react";

const MOBILE_SEARCH_GLASS_REVEAL_DISTANCE_PX = 24;
const MOBILE_SEARCH_GLASS_REDUCED_THRESHOLD_PX = 4;
const MOBILE_SEARCH_GLASS_ACTIVE_THRESHOLD = 0.04;
const TOPBAR_SCROLLER_SELECTOR = [
  ".app-material-scroll-viewport",
  ".app-tool-surface",
  ".app-tool-list-scroll",
  ".app-tool-detail-scroll",
].join(", ");

/**
 * Maps a tab-root scroll container's vertical offset to the 0..1 opacity of the
 * mobile search icon's circular liquid-glass backdrop. At scrollTop === 0 the
 * search glyph sits bare on paper; as rows scroll up behind the transparent bar
 * the glass disc reveals so the glyph stays separated from text and avatars.
 */
function computeMobileSearchGlassReveal(scrollTop: number, reducedMotion: boolean): number {
  if (!Number.isFinite(scrollTop) || scrollTop <= 0) return 0;
  if (reducedMotion) return scrollTop > MOBILE_SEARCH_GLASS_REDUCED_THRESHOLD_PX ? 1 : 0;
  return Math.round(Math.min(1, scrollTop / MOBILE_SEARCH_GLASS_REVEAL_DISTANCE_PX) * 1000) / 1000;
}

function isActiveTopbarScroller(element: HTMLElement, header: HTMLElement, headerBottom: number): boolean {
  if (element === header || header.contains(element)) return false;
  if (element.closest("[inert], [aria-hidden='true'], [role='dialog'], [data-slot='sheet-content']")) {
    return false;
  }
  if (element.scrollHeight <= element.clientHeight + 1) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  return rect.top <= headerBottom + 1;
}

function readActiveTopbarScrollTop(main: HTMLElement, header: HTMLElement): number {
  const headerBottom = header.getBoundingClientRect().bottom;
  let maxScrollTop = 0;
  for (const candidate of Array.from(main.querySelectorAll<HTMLElement>(TOPBAR_SCROLLER_SELECTOR))) {
    if (!isActiveTopbarScroller(candidate, header, headerBottom)) continue;
    if (candidate.scrollTop > maxScrollTop) maxScrollTop = candidate.scrollTop;
  }
  return maxScrollTop;
}

/**
 * Tracks vertical scroll inside the active tab-root scrollport beneath
 * `TopWorkspaceBar` and updates `--mobile-search-glass-reveal` +
 * `data-search-glass` directly on the header element without React re-renders.
 */
export function useMobileSearchGlassReveal(
  headerRef: RefObject<HTMLElement | null>,
  active: boolean,
  syncKey: string,
): void {
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    let lastReveal = "";
    let lastFlag = "";
    const write = (scrollTop: number) => {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const reveal = computeMobileSearchGlassReveal(scrollTop, reduced);
      const revealValue = String(reveal);
      const flagValue = reveal > MOBILE_SEARCH_GLASS_ACTIVE_THRESHOLD ? "true" : "false";
      if (revealValue !== lastReveal) {
        lastReveal = revealValue;
        header.style.setProperty("--mobile-search-glass-reveal", revealValue);
      }
      if (flagValue !== lastFlag) {
        lastFlag = flagValue;
        header.dataset.searchGlass = flagValue;
      }
    };

    if (!active) {
      write(0);
      return;
    }

    const main = header.parentElement;
    if (!main) {
      write(0);
      return;
    }

    let frame = 0;
    let postPaintTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingTarget: HTMLElement | null = null;

    const flush = () => {
      frame = 0;
      postPaintTimer = null;
      const target = pendingTarget;
      pendingTarget = null;
      if (target && target.isConnected && main.contains(target)) {
        const headerBottom = header.getBoundingClientRect().bottom;
        if (isActiveTopbarScroller(target, header, headerBottom)) {
          write(target.scrollTop);
          return;
        }
      }
      write(readActiveTopbarScrollTop(main, header));
    };

    const schedule = (target: HTMLElement | null) => {
      pendingTarget = target;
      if (frame || postPaintTimer !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        postPaintTimer = setTimeout(flush, 0);
      });
    };

    const onScroll = (event: Event) => {
      if (!(event.target instanceof HTMLElement)) return;
      schedule(event.target);
    };

    // Sync after the next paint so tab switches and search-close transitions
    // settle on the newly visible pane's scrollTop without forcing layout.
    schedule(null);

    main.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      main.removeEventListener("scroll", onScroll, { capture: true });
      if (frame) window.cancelAnimationFrame(frame);
      if (postPaintTimer !== null) clearTimeout(postPaintTimer);
    };
  }, [headerRef, active, syncKey]);
}
