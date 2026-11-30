"use client";

import { useLayoutEffect, type RefObject } from "react";

/** Headers that sit in the top band, where the search icon floats. */
const BAND_HEADERS = ".app-panel-header, .app-band-header, .app-tool-detail-header";
const CLEARED = "data-global-search-clearance";

/**
 * Any header in the top band that runs under the window's search icon ends
 * its controls before it: a conversation's ⋯ when no details column sits
 * beside it, a page's History and Share, a conversation docked beside a page.
 * The icon measures them, so no view has to know where it is.
 */
export function useGlobalSearchClearance(iconRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const iconElement = iconRef.current;
    if (!iconElement) return undefined;
    let frame = 0;
    let measuredHeaders: HTMLElement[] = [];
    let lastGeometry = "";
    const originalPadding = new Map<HTMLElement, { inline: string; base: number }>();
    const restoreHeader = (header: HTMLElement) => {
      const saved = originalPadding.get(header);
      if (!saved) return;
      header.style.paddingRight = saved.inline;
      header.removeAttribute(CLEARED);
      originalPadding.delete(header);
    };
    const clear = () => {
      for (const [header, saved] of originalPadding) {
        header.style.paddingRight = saved.inline;
        header.removeAttribute(CLEARED);
      }
      originalPadding.clear();
    };
    const update = () => {
      frame = 0;
      const headers = Array.from(document.querySelectorAll<HTMLElement>(BAND_HEADERS));
      const icon = iconElement.getBoundingClientRect();
      const boxes = headers.map((header) => header.getBoundingClientRect());
      const geometry = [icon, ...boxes].map((box) => `${box.left}:${box.top}:${box.right}:${box.bottom}`).join(";");
      if (geometry === lastGeometry && headers.length === measuredHeaders.length &&
        headers.every((header, index) => header === measuredHeaders[index])) return;
      for (const header of measuredHeaders) if (!headers.includes(header)) resize?.unobserve(header);
      for (const header of headers) if (!measuredHeaders.includes(header)) resize?.observe(header);
      measuredHeaders = headers;
      lastGeometry = geometry;
      if (!icon.width) {
        clear();
        return;
      }
      // Read phase: compute desired padding using already-read boxes and cached
      // base paddings so we never interleave clear() writes before layout reads.
      const nextCleared = new Set<HTMLElement>();
      const changes: Array<{ header: HTMLElement; inline: string; base: number; padding: number }> = [];
      for (let index = 0; index < headers.length; index += 1) {
        const header = headers[index]!;
        const box = boxes[index]!;
        if (!box.width || box.bottom <= icon.top || box.top >= icon.bottom) continue;
        if (box.right <= icon.left || box.left >= icon.right) continue;
        nextCleared.add(header);
        const saved = originalPadding.get(header);
        const base = saved ? saved.base : (parseFloat(getComputedStyle(header).paddingRight) || 0);
        const inline = saved ? saved.inline : header.style.paddingRight;
        changes.push({ header, inline, base, padding: base + box.right - icon.left + 12 });
      }
      // Write phase: restore headers no longer overlapping, apply updated paddings.
      for (const header of Array.from(originalPadding.keys())) {
        if (!nextCleared.has(header)) restoreHeader(header);
      }
      for (const { header, inline, base, padding } of changes) {
        const nextValue = `${padding}px`;
        if (!originalPadding.has(header)) originalPadding.set(header, { inline, base });
        if (header.style.paddingRight !== nextValue) header.style.paddingRight = nextValue;
        if (!header.hasAttribute(CLEARED)) header.setAttribute(CLEARED, "");
      }
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const desktopQuery = window.matchMedia?.("(min-width: 768px)");
    const NON_BAND_CONTAINERS = ".app-message-timeline, .ProseMirror, .app-composer, .app-sidebar-pane-body";
    let resize: ResizeObserver | null = null;
    let mutations: MutationObserver | null = null;
    let listening = false;
    const stop = () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      resize?.disconnect();
      resize = null;
      mutations?.disconnect();
      mutations = null;
      if (listening) {
        window.removeEventListener("resize", schedule);
        listening = false;
      }
      clear();
    };
    const start = () => {
      if (listening) return;
      resize = new ResizeObserver(schedule);
      resize.observe(document.body);
      resize.observe(iconElement);
      update();
      mutations = new MutationObserver((records) => {
        // A message, editor keystroke, composer hint, or sidebar row cannot
        // add/remove a top-band header; skip subtree scans inside those regions.
        const containsHeader = (node: Node) => node instanceof Element &&
          (node.matches(BAND_HEADERS) || node.querySelector(BAND_HEADERS) !== null);
        for (const record of records) {
          if (record.target instanceof Element && record.target.closest(NON_BAND_CONTAINERS)) continue;
          if ([...record.addedNodes, ...record.removedNodes].some(containsHeader)) {
            schedule();
            return;
          }
        }
      });
      mutations.observe(document.body, { childList: true, subtree: true });
      window.addEventListener("resize", schedule);
      listening = true;
    };
    // The global search icon is `hidden md:flex`: skip attaching document-wide
    // observers on mobile viewports where it is never visible.
    const syncViewport = () => {
      if (!desktopQuery || desktopQuery.matches) start();
      else stop();
    };
    syncViewport();
    desktopQuery?.addEventListener("change", syncViewport);
    return () => {
      desktopQuery?.removeEventListener("change", syncViewport);
      stop();
    };
  }, [iconRef]);
}
