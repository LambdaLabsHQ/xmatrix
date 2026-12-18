// Ask about what you are reading, right on the page. As soon as the person
// selects text, this script frames the extension's surface under it
// (app/ask.html, built from apps/web extension-app/ask.tsx):
// - When no side panel is open: the floating question capsule. Pressing Enter
//   expands it in place into a live inline conversation card (page scrolling
//   no longer dismisses it). Minimizing or clicking away docks a quiet tab on
//   the right viewport edge so the person can always open the side panel back
//   onto that conversation.
// - When the side panel is already open for this tab: the right-edge dock
//   and selection popups stay hidden so there are never competing surfaces.
//
// This script draws nothing of its own: it hands the extension the selected
// text (background.js keeps it for this tab, in this browser), then places,
// sizes and hides the frame. The frame reads its passage and session from the
// extension, never from this page.
//
// It runs on every page only after the person turned that on (it is
// registered with the web-page access they granted, background.js
// syncSelectionScript). The context menu's "Ask about…" injects it into the
// one tab it was used on (activeTab) and opens the box at once.
(() => {
  if (window.top !== window) return;
  // A page open while the extension updated still runs the old script, cut off from the extension (it can no
  // longer hand over a passage). The extension injects this one into such pages: the old one steps aside.
  globalThis.__xmatrixAsk?.stop?.();
  // After a reload Chrome may give the new script a fresh world, where the old one is not seen: its frame still is.
  for (const old of document.querySelectorAll('iframe[title="Ask xMatrix"]')) {
    if (old.src.startsWith(chrome.runtime.getURL(""))) old.remove();
  }

  // Keep in sync with src/own-web-app.js (verified by test/page-tab.test.mjs).
  const OWN_WEB_APP_ORIGINS = new Set([
    "https://xmatrix.sh",
    "https://beta.xmatrix.sh",
    "https://xmatrix.page",
    "https://beta.xmatrix.page",
  ]);
  const OWN_SERVICE_ORIGINS = new Set([
    "https://auth.xmatrix.page",
    "https://hub.xmatrix.page",
    "https://beta-hub.xmatrix.page",
    "https://xmatrix-hub.xmatrix.sh",
    "https://beta-hub.xmatrix.sh",
  ]);
  const OWN_WEB_APP_PATH_PREFIXES = [
    "/app", "/workspace", "/login", "/reset-password", "/upgrade-required", "/billing",
    "/console", "/account", "/oauth", "/connect", "/spaces",
    "/agents", "/analytics", "/channels", "/dashboard", "/logs", "/security", "/settings", "/team", "/import",
  ];
  function isOwnWebAppUrl(href) {
    if (typeof href !== "string" || !href) return false;
    try {
      const parsed = new URL(href);
      if (OWN_SERVICE_ORIGINS.has(parsed.origin)) return true;
      if (!OWN_WEB_APP_ORIGINS.has(parsed.origin)) return false;
      const { pathname } = parsed;
      return OWN_WEB_APP_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
    } catch {
      return false;
    }
  }
  if (isOwnWebAppUrl(location.href)) return;
  const listeners = [];
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    listeners.push(() => target.removeEventListener(type, handler, options));
  };

  const ASK_PAGE = chrome.runtime.getURL("app/ask.html");
  const ORIGIN = new URL(ASK_PAGE).origin;
  let frame = null;
  let frameReady = false;
  /** Message queued until the extension frame reports ready. */
  let pendingMessage = null;
  /** Current surface mode: hidden | ask | thread | dock. */
  let mode = "hidden";
  let panelOpen = false;
  let hasThread = false;
  let anchor = null;
  let anchorRange = null;
  let anchorScrollX = 0;
  let anchorScrollY = 0;
  let baseFrameTop = 0;
  let baseFrameLeft = 0;
  let shown = "";
  let layout = { placement: "below", maxPanelHeight: 320 };
  let lastSize = null;
  let lastFrameHeight = 0;
  let askPanelOpen = false;
  let askCollapsedHeight = 0;
  let pendingResetDraftAfterDrag = false;
  /** Whether the user has actively interacted with an open inline thread card. */
  let threadEngaged = false;
  /** Whether the user is actively typing/composing or has an in-flight send inside the inline thread card. */
  let threadActiveEditing = false;
  let threadOpenedAt = 0;
  let pendingOutsideClick = null;
  let hostSelectionActive = false;
  let selectionChangedSinceLastStage = false;
  let selectionSeq = 0;

  const MAX_COPY_HTML_CHARS = 64 * 1024;
  const PEEK_SCROLL_DISMISS_PX = 80;
  const OFFSCREEN_MARGIN_PX = 24;
  const INTERACTIVE_SELECTOR = [
    "a", "button", "input", "textarea", "select", "summary", "details", "label",
    "video", "audio", "[contenteditable]", "[contenteditable='true']",
    '[role="button"]', '[role="tab"]', '[role="menuitem"]', '[role="checkbox"]',
    '[role="switch"]', '[role="combobox"]', '[role="option"]', '[role="link"]',
  ].join(",");

  function isInteractiveTarget(target) {
    if (!target || typeof target.closest !== "function") return false;
    return target.closest(INTERACTIVE_SELECTOR) !== null;
  }

  function captureSelectionRange() {
    try {
      const selection = globalThis.getSelection();
      if (!selection || !selection.rangeCount) return null;
      const range = selection.getRangeAt(selection.rangeCount - 1);
      return typeof range?.cloneRange === "function" ? range.cloneRange() : null;
    } catch {
      return null;
    }
  }

  function liveAnchorRect() {
    if (!anchor) return null;
    if (anchorRange) {
      try {
        const startNode = anchorRange.startContainer;
        if (startNode && startNode.isConnected !== false) {
          const r = anchorRange.getBoundingClientRect();
          if (r && (r.width > 0 || r.height > 0 || r.top !== 0 || r.bottom !== 0)) {
            return r;
          }
        }
      } catch {
        // Detached range: fall back to window scroll delta.
      }
    }
    const dx = (window.scrollX || 0) - anchorScrollX;
    const dy = (window.scrollY || 0) - anchorScrollY;
    return {
      top: anchor.top - dy,
      bottom: anchor.bottom - dy,
      left: anchor.left - dx,
      width: anchor.width ?? 0,
      height: anchor.height ?? 0,
    };
  }

  function scrollOffsetFromAnchor() {
    if (!anchor) return { dx: 0, dy: 0, current: null };
    const current = liveAnchorRect();
    if (!current) return { dx: 0, dy: 0, current: null };
    return {
      dx: current.left - anchor.left,
      dy: current.top - anchor.top,
      current,
    };
  }

  /**
   * Captures the active selection's rich HTML strictly in memory (never written to
   * chrome.storage, retained only in extension memory) so Cmd+C inside the focused
   * extension surface can preserve formatted rich copy.
   */
  function captureSelectionHtml() {
    try {
      const selection = globalThis.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) return "";
      const container = document.createElement("div");
      for (let i = 0; i < selection.rangeCount; i += 1) {
        container.appendChild(selection.getRangeAt(i).cloneContents());
      }
      const html = container.innerHTML;
      return html && html.length <= MAX_COPY_HTML_CHARS ? html : "";
    } catch {
      return "";
    }
  }

  function clearStoredPassage(seq = selectionSeq) {
    chrome.runtime.sendMessage({ type: "askClearPassage", seq }).catch(() => undefined);
  }

  /**
   * The box is made, hidden, as soon as the person starts selecting, so its
   * page and the App's scripts load while they drag; by the time they let go
   * it only has to show the passage. It stays, hidden, for the next selection.
   */
  function ensureFrame() {
    if (frame) return;
    frameReady = false;
    frame = document.createElement("iframe");
    frame.src = ASK_PAGE;
    frame.title = "Ask xMatrix";
    frame.allow = "clipboard-write";
    // Transparent only when the frame's color scheme is the page's it frames: the App's page is light.
    frame.style.cssText = "all: initial; position: fixed; z-index: 2147483647; border: 0; background: transparent; "
      // It lays out at a box's size, hidden, until it says how big the surface is.
      + "color-scheme: light; width: 480px; height: 240px; top: 0; left: 0; right: auto; visibility: hidden;";
    document.documentElement.append(frame);
  }

  /** Visual gap between the selection and the capsule, and between the capsule and the viewport edges. */
  const GAP = 8;
  const EDGE_MARGIN = 8;
  const DEFAULT_TOP_INSET = 12;
  const DEFAULT_BOTTOM_INSET = 36;
  const DEFAULT_SIDE_INSET = 24;
  // Unified room threshold for both ask capsule and inline thread card so pressing Enter
  // never flips placement or jumps over the selected text.
  const PREFERRED_ROOM = 400;
  // Vertical budget inside the capsule for the input row and chrome before the completion list scrolls.
  const COMPOSER_CHROME_HEIGHT = 84;
  const MIN_PANEL_HEIGHT = 120;
  const MIN_SIDE_ROOM = 80;

  /**
   * Picks which side of the selection the box opens on and how tall its
   * completion list may grow there without covering the selection or leaving
   * the viewport:
   * - below (dropdown downward) whenever below has comfortable room or at least as much room as above;
   * - above (popup upward) when below is tight and above has more room;
   * - pinned near the bottom opening upward if a huge selection leaves neither side with room.
   */
  function chooseLayout(rect, viewportHeight, preferredRoom = PREFERRED_ROOM) {
    const spaceBelow = Math.max(0, viewportHeight - EDGE_MARGIN - (rect.bottom + GAP));
    const spaceAbove = Math.max(0, rect.top - GAP - EDGE_MARGIN);
    if (Math.max(spaceBelow, spaceAbove) < MIN_SIDE_ROOM) {
      const available = Math.max(MIN_SIDE_ROOM, viewportHeight - EDGE_MARGIN * 2);
      return {
        placement: "above",
        maxPanelHeight: Math.max(MIN_PANEL_HEIGHT, Math.floor(available - COMPOSER_CHROME_HEIGHT)),
      };
    }
    const placement = spaceBelow < preferredRoom && spaceAbove > spaceBelow ? "above" : "below";
    const available = placement === "above" ? spaceAbove : spaceBelow;
    return {
      placement,
      maxPanelHeight: Math.max(MIN_PANEL_HEIGHT, Math.floor(available - COMPOSER_CHROME_HEIGHT)),
    };
  }

  /** Delivers the latest surface transition once the extension frame is ready. */
  function deliver() {
    if (!frame || !frameReady || !pendingMessage) return;
    const message = pendingMessage;
    pendingMessage = null;
    frame.contentWindow?.postMessage(message, ORIGIN);
  }

  /** Wakes the extension's service worker (and renews its sign-in if due) while the person is still selecting. */
  let warmed = 0;
  function warm() {
    if (Date.now() - warmed < 20_000) return;
    warmed = Date.now();
    chrome.runtime.sendMessage({ type: "askWarm" }).catch(() => undefined);
  }

  /** Fully hidden, not removed: the next selection opens it again at once. */
  function hide({ resetDraft = true } = {}) {
    const wasAsk = mode === "ask";
    const wasThread = mode === "thread";
    if (frame) {
      if (resetDraft && (wasAsk || pendingResetDraftAfterDrag) && frameReady) {
        frame.contentWindow?.postMessage({ xmatrixAsk: "reset-draft" }, ORIGIN);
      }
      if (wasThread && frameReady) {
        frame.contentWindow?.postMessage({ xmatrixAsk: "unstage-quote" }, ORIGIN);
      }
      frame.style.visibility = "hidden";
      frame.style.clipPath = "none";
    }
    if (resetDraft && (wasAsk || wasThread)) clearStoredPassage();
    if (frame && document.activeElement === frame) frame.blur();
    mode = "hidden";
    shown = "";
    anchorRange = null;
    lastSize = null;
    lastFrameHeight = 0;
    askPanelOpen = false;
    askCollapsedHeight = 0;
    threadEngaged = false;
    threadActiveEditing = false;
    pendingOutsideClick = null;
    hostSelectionActive = false;
    pendingResetDraftAfterDrag = !resetDraft && wasAsk;
    pendingMessage = null;
  }

  /**
   * Computes a fixed vertical runway for `ask` mode so the iframe's `top` and
   * `height` never move while typing or opening/closing `@` completion; `clip-path`
   * reveals only the active capsule/list and keeps the unused runway click-through.
   */
  function askFrameBox(rect, viewportHeight, chosenLayout, topInset = DEFAULT_TOP_INSET, bottomInset = DEFAULT_BOTTOM_INSET) {
    if (chosenLayout.placement === "above") {
      const visibleBottom = Math.max(EDGE_MARGIN + 64, Math.min(rect.top - GAP, viewportHeight - EDGE_MARGIN));
      const availableVisible = Math.max(80, visibleBottom - EDGE_MARGIN);
      const reservedHeight = Math.min(viewportHeight + topInset + bottomInset, Math.ceil(availableVisible + topInset + bottomInset));
      const fixedTop = visibleBottom + bottomInset - reservedHeight;
      return { fixedTop, reservedHeight };
    }
    const visibleTop = Math.max(EDGE_MARGIN, Math.min(rect.bottom + GAP, viewportHeight - EDGE_MARGIN - 64));
    // Leave full shadow clearance above the viewport bottom edge so the card's drop shadow is never clipped.
    const bottomClearance = Math.max(EDGE_MARGIN, bottomInset);
    const availableVisible = Math.max(80, viewportHeight - bottomClearance - visibleTop);
    const reservedHeight = Math.min(viewportHeight + topInset, Math.ceil(availableVisible + topInset + bottomInset));
    const fixedTop = visibleTop - topInset;
    return { fixedTop, reservedHeight };
  }

  /** Pre-sizes the hidden iframe to its fixed `ask`/`thread` runway before showing, so 100vh is already settled. */
  function prepareAskFrameBox() {
    if (!frame || !anchor || (mode !== "ask" && mode !== "thread")) return;
    askPanelOpen = false;
    askCollapsedHeight = 0;
    const { fixedTop, reservedHeight } = askFrameBox(anchor, innerHeight, layout);
    lastFrameHeight = reservedHeight;
    frame.style.right = "auto";
    frame.style.top = `${fixedTop}px`;
    frame.style.height = `${reservedHeight}px`;
    frame.style.clipPath = "none";
  }

  /**
   * Two-tier clip-path for `ask` / `thread`:
   * - Resting (`askPanelOpen === false`): hugs the exact surface height so the webpage below stays interactive.
   * - Completion open (`mode === "ask" && askPanelOpen`): opens ONCE to `collapsedHeight + maxPanelHeight`
   *   so filtering/backspacing/growing candidates never moves the clip edge or flickers a frame.
   */
  function applySurfaceClipPath(frameHeight, surfaceHeight) {
    if (!frame) return;
    const visibleHeight = mode === "ask" && askPanelOpen
      ? Math.min(frameHeight, Math.max(surfaceHeight, (askCollapsedHeight || surfaceHeight) + layout.maxPanelHeight))
      : surfaceHeight;
    const unused = Math.max(0, frameHeight - visibleHeight);
    frame.style.clipPath = unused > 0
      ? (layout.placement === "above"
        ? `inset(${unused}px 0px 0px 0px)`
        : `inset(0px 0px ${unused}px 0px)`)
      : "none";
  }

  /** Docks a compact tab flush to the right viewport edge when this page already has a thread and the panel is closed. */
  function showDock({ soft = false } = {}) {
    askPanelOpen = false;
    askCollapsedHeight = 0;
    threadEngaged = false;
    threadActiveEditing = false;
    pendingOutsideClick = null;
    hostSelectionActive = false;
    anchorRange = null;
    if (panelOpen || !hasThread) return hide();
    clearStoredPassage();
    if (frame && document.activeElement === frame) frame.blur();
    mode = "dock";
    shown = "";
    lastSize = null;
    ensureFrame();
    pendingMessage = soft ? { xmatrixAsk: "dock", soft: true } : { xmatrixAsk: "dock" };
    deliver();
  }

  /** Soft-docks an engaged inline card (scrolled off-screen or settled click-outside), preserving mid-thought multi-quote state. */
  function softDock() {
    if (hasThread && !panelOpen) showDock({ soft: true });
    else hide();
  }

  /** Closes the active popup: returns to the right-edge dock if this page already has a thread, else hides cleanly. */
  function dismiss() {
    if (hasThread && !panelOpen) showDock();
    else hide();
  }

  /**
   * Positions the visible surface inside the viewport:
   * - `dock`: flush to the right edge at ~42% viewport height so the user knows the right side panel can be opened.
   * - `ask`: fixed vertical runway (`top` + `height` constant) with `clip-path` hugging the visible capsule/list
   *   so opening/closing `@` completion never causes a cross-origin iframe resize or frame jump.
   * - `thread`: anchored beside the selection and clamped cleanly inside viewport bounds.
   */
  function place(width, height, insets) {
    if (!frame || mode === "hidden") return;
    if (mode === "dock") {
      const frameWidth = Math.min(width, innerWidth);
      const frameHeight = Math.min(height, innerHeight);
      const top = Math.max(EDGE_MARGIN, Math.min(innerHeight - EDGE_MARGIN - frameHeight, Math.round(innerHeight * 0.42 - frameHeight / 2)));
      frame.style.left = "auto";
      frame.style.right = "0px";
      frame.style.top = `${top}px`;
      frame.style.width = `${frameWidth}px`;
      frame.style.height = `${frameHeight}px`;
      frame.style.clipPath = "none";
      frame.style.visibility = "visible";
      return;
    }
    if (!anchor || (mode === "ask" && !shown)) return;
    const topInset = Number.isFinite(insets?.topInset) ? insets.topInset : DEFAULT_TOP_INSET;
    const bottomInset = Number.isFinite(insets?.bottomInset) ? insets.bottomInset : DEFAULT_BOTTOM_INSET;
    const leftInset = Number.isFinite(insets?.leftInset) ? insets.leftInset : DEFAULT_SIDE_INSET;
    const rightInset = Number.isFinite(insets?.rightInset) ? insets.rightInset : DEFAULT_SIDE_INSET;
    const frameWidth = Math.min(width, innerWidth - 2 * EDGE_MARGIN + leftInset + rightInset);
    const minLeft = EDGE_MARGIN - leftInset;
    const maxLeft = innerWidth - EDGE_MARGIN - (frameWidth - rightInset);
    const left = Math.max(minLeft, Math.min(anchor.left - leftInset, maxLeft));

    if (mode === "ask" || mode === "thread") {
      const { fixedTop, reservedHeight } = askFrameBox(anchor, innerHeight, layout, topInset, bottomInset);
      const frameHeight = Math.max(reservedHeight, Math.min(height, innerHeight + topInset + bottomInset));
      const top = layout.placement === "above"
        ? fixedTop - (frameHeight - reservedHeight)
        : fixedTop;
      const bottomLimit = layout.placement === "below"
        ? innerHeight - frameHeight
        : innerHeight - EDGE_MARGIN - (frameHeight - bottomInset);
      const clampedTop = Math.max(EDGE_MARGIN - topInset, Math.min(top, bottomLimit));
      lastFrameHeight = frameHeight;
      baseFrameTop = clampedTop;
      baseFrameLeft = left;
      const { dx, dy } = mode === "thread" ? scrollOffsetFromAnchor() : { dx: 0, dy: 0 };
      const liveLeft = Math.max(minLeft, Math.min(left + dx, maxLeft));
      if (mode === "ask" && !askPanelOpen) askCollapsedHeight = height;
      const wasHidden = frame.style.visibility !== "visible";
      frame.style.right = "auto";
      frame.style.top = `${clampedTop + dy}px`;
      frame.style.left = `${liveLeft}px`;
      frame.style.width = `${frameWidth}px`;
      frame.style.height = `${frameHeight}px`;
      applySurfaceClipPath(frameHeight, height);
      frame.style.visibility = "visible";
      if (wasHidden && (mode === "thread" || mode === "ask")) {
        try {
          frame.focus?.({ preventScroll: true });
        } catch {
          frame.focus?.();
        }
        frame.contentWindow?.postMessage({ xmatrixAsk: "shown" }, ORIGIN);
      }
      return;
    }

    const frameHeight = Math.min(height, innerHeight + topInset + bottomInset);
    const rawTop = layout.placement === "above"
      ? anchor.top - GAP - frameHeight + bottomInset
      : anchor.bottom + GAP - topInset;
    const minTop = EDGE_MARGIN - topInset;
    const maxTop = innerHeight - EDGE_MARGIN - (frameHeight - bottomInset);
    const top = Math.max(minTop, Math.min(rawTop, maxTop));
    frame.style.right = "auto";
    frame.style.top = `${top}px`;
    frame.style.left = `${left}px`;
    frame.style.width = `${frameWidth}px`;
    frame.style.height = `${frameHeight}px`;
    frame.style.clipPath = "none";
    frame.style.visibility = "visible";
  }

  function selectionRect() {
    const selection = globalThis.getSelection();
    if (!selection?.rangeCount) return null;
    const rect = selection.getRangeAt(selection.rangeCount - 1).getBoundingClientRect();
    return rect.width || rect.height ? rect : null;
  }

  /** Typing in a field selects text too; the box stays out of the way there. */
  function inEditable() {
    const active = document.activeElement;
    return Boolean(active && active !== frame && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/u.test(active.tagName)));
  }

  /**
   * Opens the floating surface beside `rect` for selected `text`:
   * - Always stores the passage via trusted extension IPC (`askPrepare`) — NEVER
   *   sends quote text/HTML/URL over window.postMessage where a hostile page could
   *   spoof it. `postMessage` carries only surface state and monotonic `seq`.
   * - Tab already has a bound Flow and side panel is closed -> opens the inline
   *   live document card (`thread`) directly in Peek state;
   * - Brand-new page with no conversation yet -> floating `ask` capsule;
   * - Side panel already open -> minimal 1-line floating `ask` bar beside the selection.
   */
  async function open(text, rect, html = "") {
    const seq = ++selectionSeq;
    pendingResetDraftAfterDrag = false;
    pendingOutsideClick = null;
    anchor = { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width ?? 0, height: rect.height ?? 0 };
    anchorRange = captureSelectionRange();
    anchorScrollX = window.scrollX || 0;
    anchorScrollY = window.scrollY || 0;
    shown = text;
    hostSelectionActive = true;
    selectionChangedSinceLastStage = false;
    if (mode === "dock" && frame) {
      frame.style.visibility = "hidden";
      frame.style.clipPath = "none";
    }
    ensureFrame();
    if (!panelOpen && frame) {
      frame.style.clipPath = "inset(50%)";
      frame.style.visibility = "visible";
      frame.focus({ preventScroll: true });
    }
    const prepared = await chrome.runtime.sendMessage({
      type: "askPrepare",
      text,
      ...(html ? { html } : {}),
      title: document.title,
      url: location.href,
      referrer: document.referrer,
      seq,
    });
    if (seq !== selectionSeq || shown !== text) return;
    if (prepared?.ok && prepared.value) {
      if (typeof prepared.value.panelOpen === "boolean") panelOpen = prepared.value.panelOpen;
      if (typeof prepared.value.hasThread === "boolean") hasThread = prepared.value.hasThread;
    }
    // Whenever the side panel is closed, open directly as a live document (`thread`) —
    // even on brand-new tabs with no Flow yet. Keep the 1-line `ask` bar only when the
    // side panel is already open beside this tab.
    const nextMode = !panelOpen ? "thread" : "ask";
    mode = nextMode;
    if (nextMode === "thread") {
      threadEngaged = false;
      threadActiveEditing = false;
      threadOpenedAt = Date.now();
    }
    layout = chooseLayout(anchor, innerHeight, PREFERRED_ROOM);
    prepareAskFrameBox();
    // A visibility:hidden iframe cannot receive input. Keep it clipped until
    // layout arrives, but allow the extension's text field to take focus now.
    if (frame && nextMode === "thread" && frame.style.visibility === "hidden") {
      frame.style.clipPath = "inset(50%)";
      frame.style.visibility = "visible";
    }
    try {
      frame?.focus?.({ preventScroll: true });
    } catch {
      frame?.focus?.();
    }
    pendingMessage = {
      xmatrixAsk: "prepared",
      mode: nextMode,
      panelOpen,
      hasThread,
      placement: layout.placement,
      maxPanelHeight: layout.maxPanelHeight,
      seq,
    };
    deliver();
  }

  function onSelection() {
    if (isOwnWebAppUrl(location.href)) {
      hasThread = false;
      hide();
      return;
    }
    if (document.activeElement === frame) return;
    const text = String(globalThis.getSelection() ?? "").trim();
    const rect = selectionRect();
    if (mode === "thread") {
      const selectionUpdated = selectionChangedSinceLastStage || text !== shown;
      if (text.length >= 2 && rect && !inEditable() && selectionUpdated) {
        pendingOutsideClick = null;
        selectionChangedSinceLastStage = false;
        const html = captureSelectionHtml();
        const seq = ++selectionSeq;
        shown = text;
        hostSelectionActive = true;
        // Claim focus on the same mouseup frame so fast typing right after
        // re-selecting lands inside the card instead of the host webpage.
        try {
          frame?.focus?.({ preventScroll: true });
        } catch {
          frame?.focus?.();
        }
        // Store the passage via trusted extension IPC and signal ask.html to read it
        // without moving the open card anchor.
        chrome.runtime.sendMessage({
          type: "askPrepare",
          text,
          ...(html ? { html } : {}),
          title: document.title,
          url: location.href,
          referrer: document.referrer,
          seq,
        }).then(() => {
          if (seq !== selectionSeq || mode !== "thread") return;
          if (frame && frameReady) {
            frame.contentWindow?.postMessage({ xmatrixAsk: "stage-quote", seq }, ORIGIN);
          }
        }).catch(() => undefined);
        return;
      }
      if (pendingOutsideClick) {
        const outside = pendingOutsideClick;
        pendingOutsideClick = null;
        if (!threadEngaged) {
          dismiss();
        } else if (!outside.interactive && !threadActiveEditing) {
          softDock();
        }
      }
      return;
    }
    if (text.length < 2 || !rect || inEditable()) {
      if (pendingResetDraftAfterDrag) {
        pendingResetDraftAfterDrag = false;
        if (frame && frameReady) frame.contentWindow?.postMessage({ xmatrixAsk: "reset-draft" }, ORIGIN);
      }
      if (mode === "ask") dismiss();
      return;
    }
    pendingResetDraftAfterDrag = false;
    if (text === shown && mode === "ask") return;
    const html = captureSelectionHtml();
    open(text, rect, html).catch(() => dismiss());
  }

  listen(window, "message", (event) => {
    // Only the frame this script made, from the extension.
    if (!frame || event.source !== frame.contentWindow || event.origin !== ORIGIN || !event.data?.xmatrixAsk) return;
    if (event.data.type === "ready") {
      frameReady = true;
      deliver();
    } else if (event.data.type === "size") {
      const { width, height, topInset, bottomInset, leftInset, rightInset } = event.data;
      if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
        lastSize = { width, height, topInset, bottomInset, leftInset, rightInset };
        place(width, height, lastSize);
      }
    } else if (event.data.type === "panel") {
      if (mode === "ask") {
        askPanelOpen = Boolean(event.data.open);
        if (lastFrameHeight > 0 && lastSize) applySurfaceClipPath(lastFrameHeight, lastSize.height);
      }
    } else if (event.data.type === "engaged") {
      if (mode === "thread") {
        threadEngaged = true;
        pendingOutsideClick = null;
      }
    } else if (event.data.type === "activity") {
      if (mode === "thread") {
        threadActiveEditing = event.data.active === true;
        if (threadActiveEditing) {
          threadEngaged = true;
          pendingOutsideClick = null;
        }
      }
    } else if (event.data.type === "mode") {
      if (event.data.mode === "thread") {
        askPanelOpen = false;
        askCollapsedHeight = 0;
        mode = "thread";
        hasThread = true;
        threadEngaged = true;
        pendingOutsideClick = null;
        if (!anchor) {
          anchor = { top: 64, bottom: 64, left: Math.max(EDGE_MARGIN, innerWidth - 520), width: 0, height: 0 };
          anchorScrollX = window.scrollX || 0;
          anchorScrollY = window.scrollY || 0;
        }
      } else if (event.data.mode === "ask") {
        askPanelOpen = false;
        askCollapsedHeight = 0;
        mode = "ask";
        hasThread = false;
      } else if (event.data.mode === "dock") {
        if (hasThread) showDock();
        else hide();
      }
    } else if (event.data.type === "docked") {
      // Side panel opened via ◫ or edge dock: hide the in-page surface cleanly.
      hasThread = true;
      hide();
    } else if (event.data.type === "close") {
      dismiss();
    }
  });

  // Keep the open surface adapted if the browser window is resized around it.
  listen(window, "resize", () => {
    if (!frame || mode === "hidden") return;
    if (mode === "dock") {
      if (lastSize) place(lastSize.width, lastSize.height, lastSize);
      return;
    }
    if (!anchor) return;
    const live = liveAnchorRect();
    if (live) {
      anchor = { top: live.top, bottom: live.bottom, left: live.left, width: live.width ?? 0, height: live.height ?? 0 };
      anchorScrollX = window.scrollX || 0;
      anchorScrollY = window.scrollY || 0;
    }
    if (mode === "ask" || mode === "thread") {
      const next = chooseLayout(anchor, innerHeight);
      if (next.placement !== layout.placement || next.maxPanelHeight !== layout.maxPanelHeight) {
        layout = next;
        frame.contentWindow?.postMessage({
          xmatrixAsk: "layout",
          placement: layout.placement,
          maxPanelHeight: layout.maxPanelHeight,
        }, ORIGIN);
      }
    }
    if (lastSize) place(lastSize.width, lastSize.height, lastSize);
  });

  // Intent-aware click outside:
  // - Never flash-close on mousedown (could be the start of a drag selection).
  // - Wait for mouseup: drag-select stages/appends quote; plain click on blank space
  //   dismisses Peek or soft-docks a settled engaged card; clicking interactive webpage
  //   controls (buttons, tabs, summaries, inputs) or clicking while actively editing keeps it open.
  listen(document, "mousedown", (event) => {
    if (event.target === frame) return;
    if (mode === "ask") hide({ resetDraft: false });
    else if (mode === "thread") pendingOutsideClick = { interactive: isInteractiveTarget(event.target) };
  }, true);
  listen(window, "blur", () => {
    if (pendingResetDraftAfterDrag) {
      pendingResetDraftAfterDrag = false;
      if (frame && frameReady) frame.contentWindow?.postMessage({ xmatrixAsk: "reset-draft" }, ORIGIN);
    }
  });
  // The person is selecting text (not just clicking): get the box ready while they drag,
  // and pre-warm the embedded App on drag-start when this tab already has a bound thread (Item 4).
  let prewarmedDrag = false;
  listen(document, "selectionchange", () => {
    if (isOwnWebAppUrl(location.href)) {
      prewarmedDrag = false;
      selectionChangedSinceLastStage = false;
      if (mode !== "hidden") {
        hasThread = false;
        hide();
      }
      return;
    }
    const collapsed = globalThis.getSelection()?.isCollapsed !== false;
    if (collapsed || inEditable()) {
      prewarmedDrag = false;
      selectionChangedSinceLastStage = false;
      if (collapsed && hostSelectionActive) {
        hostSelectionActive = false;
        if (frame && frameReady && (mode === "ask" || mode === "thread")) {
          frame.contentWindow?.postMessage({ xmatrixAsk: "host-selection-cleared" }, ORIGIN);
        }
      }
      return;
    }
    selectionChangedSinceLastStage = true;
    // Even a retained dock may outlive its session. Overlap the throttled
    // session check with the drag, without sending URL, title or selection.
    warm();
    if (!panelOpen && (mode === "dock" || mode === "hidden") && frame && frameReady && !prewarmedDrag) {
      prewarmedDrag = true;
      frame.contentWindow?.postMessage({ xmatrixAsk: "prewarm" }, ORIGIN);
      return;
    }
    if (frame && frameReady) return;
    ensureFrame();
  });
  listen(window, "mouseup", (event) => {
    if (event.target === frame) return;
    prewarmedDrag = false;
    setTimeout(onSelection, 0);
  });
  // Keep an open inline thread card synced with client-side history navigation (Item 2).
  const notifyClientPageChange = () => {
    if (isOwnWebAppUrl(location.href)) {
      hasThread = false;
      hide();
      return;
    }
    if (mode === "thread" && frame && frameReady) {
      frame.contentWindow?.postMessage({ xmatrixAsk: "page-updated", title: document.title, href: location.href }, ORIGIN);
    }
  };
  listen(window, "popstate", notifyClientPageChange);
  listen(window, "hashchange", notifyClientPageChange);
  // B5: Let the frame release any off-screen warm App when this tab moves to the background.
  listen(document, "visibilitychange", () => {
    if (frame && frameReady) {
      frame.contentWindow?.postMessage({ xmatrixAsk: "visibility", hidden: Boolean(document.hidden) }, ORIGIN);
    }
  });
  listen(document, "keyup", (event) => {
    if (event.key === "Escape") {
      if (mode === "ask" || mode === "thread") dismiss();
    } else if (event.shiftKey) {
      setTimeout(onSelection, 0);
    }
  });
  // Document-anchored sticky scrolling:
  // - The floating thread card rides 1:1 with its anchored webpage paragraph (handling both
  //   window scroll and inner scroll containers via capture-phase scroll + live anchor Range).
  // - Unengaged Peek rides gently under small nudges (< 80px), then dismisses once scrolled
  //   away or once its highlighted selection leaves the viewport.
  // - Engaged thread glides with the text until the card scrolls out of the viewport, then
  //   soft-docks cleanly to the right edge so the user never loses a live conversation or
  //   cross-screen multi-quote session.
  listen(document, "scroll", () => {
    if (mode === "ask" && document.activeElement !== frame) {
      dismiss();
      return;
    }
    if (mode !== "thread" || !frame || !anchor) return;
    const { dx, dy, current } = scrollOffsetFromAnchor();
    if (!current) return;
    const topInset = Number.isFinite(lastSize?.topInset) ? lastSize.topInset : DEFAULT_TOP_INSET;
    const bottomInset = Number.isFinite(lastSize?.bottomInset) ? lastSize.bottomInset : DEFAULT_BOTTOM_INSET;
    const leftInset = Number.isFinite(lastSize?.leftInset) ? lastSize.leftInset : DEFAULT_SIDE_INSET;
    const rightInset = Number.isFinite(lastSize?.rightInset) ? lastSize.rightInset : DEFAULT_SIDE_INSET;
    const frameWidth = lastSize ? Math.min(lastSize.width, innerWidth - 2 * EDGE_MARGIN + leftInset + rightInset) : 480;
    const minLeft = EDGE_MARGIN - leftInset;
    const maxLeft = innerWidth - EDGE_MARGIN - (frameWidth - rightInset);
    const frameTopNow = baseFrameTop + dy;
    frame.style.top = `${frameTopNow}px`;
    frame.style.left = `${Math.max(minLeft, Math.min(baseFrameLeft + dx, maxLeft))}px`;

    if (!threadEngaged) {
      if (
        Date.now() - threadOpenedAt > 160
        && (Math.abs(dy) >= PEEK_SCROLL_DISMISS_PX || current.bottom <= 16 || current.top >= innerHeight - 16)
      ) {
        dismiss();
      }
      return;
    }

    const surfaceHeight = lastSize?.height ?? lastFrameHeight;
    const visibleTop = layout.placement === "above"
      ? frameTopNow + Math.max(0, lastFrameHeight - surfaceHeight) + topInset
      : frameTopNow + topInset;
    const visibleBottom = layout.placement === "above"
      ? frameTopNow + lastFrameHeight - bottomInset
      : frameTopNow + surfaceHeight - bottomInset;
    if (visibleBottom < OFFSCREEN_MARGIN_PX || visibleTop > innerHeight - OFFSCREEN_MARGIN_PX) {
      softDock();
    }
  }, { capture: true, passive: true });

  // Context menu "Ask about…" and side-panel open/close notifications from background.js.
  const onExtensionMessage = (message) => {
    if (message?.type === "open-ask") {
      if (isOwnWebAppUrl(location.href)) return;
      anchor = (!message.page && selectionRect()) || { top: 16, bottom: 16, left: innerWidth };
      shown = String(message.text ?? "");
      if (typeof message.hasThread === "boolean") hasThread = message.hasThread;
      if (mode === "dock" && frame) {
        frame.style.visibility = "hidden";
        frame.style.clipPath = "none";
      }
      mode = "ask";
      ensureFrame();
      layout = chooseLayout(anchor, innerHeight, PREFERRED_ROOM);
      prepareAskFrameBox();
      pendingMessage = {
        xmatrixAsk: "prepared",
        mode: "ask",
        panelOpen,
        hasThread,
        placement: layout.placement,
        maxPanelHeight: layout.maxPanelHeight,
      };
      deliver();
    } else if (message?.type === "page-updated") {
      if (frame && frameReady && typeof message.href === "string" && message.href) {
        frame.contentWindow?.postMessage({
          xmatrixAsk: "page-updated",
          title: typeof message.title === "string" ? message.title : document.title,
          href: message.href,
        }, ORIGIN);
      }
    } else if (message?.type === "panel-state") {
      if (message.excluded === true || isOwnWebAppUrl(location.href)) {
        panelOpen = false;
        hasThread = false;
        hide();
        return;
      }
      panelOpen = Boolean(message.open);
      if (typeof message.hasThread === "boolean") hasThread = message.hasThread;
      if (panelOpen) {
        // Hide visually at once, but keep the inline App alive until `panel-release`
        // arrives from background.js once the side panel displays the conversation.
        hide();
      } else if (hasThread && mode === "hidden") {
        showDock();
      } else if (!hasThread && mode === "dock") {
        hide();
      }
    } else if (message?.type === "panel-release") {
      if (panelOpen && frame && frameReady) {
        frame.contentWindow?.postMessage({ xmatrixAsk: "release" }, ORIGIN);
      }
    }
  };
  chrome.runtime.onMessage.addListener(onExtensionMessage);

  // Sync initial tab state: if this page already has an active thread and the side panel is closed,
  // show the right-edge dock tab right away so the user can pick up the conversation.
  Promise.resolve(chrome.runtime.sendMessage({ type: "askPageState", url: location.href }))
    .then((res) => {
      if (!res?.ok || !res.value) return;
      if (res.value.excluded || isOwnWebAppUrl(location.href)) {
        panelOpen = false;
        hasThread = false;
        hide();
        return;
      }
      panelOpen = Boolean(res.value.panelOpen);
      hasThread = Boolean(res.value.hasThread);
      if (!panelOpen && hasThread && mode === "hidden") showDock();
    })
    .catch(() => undefined);

  globalThis.__xmatrixAsk = {
    stop() {
      for (const remove of listeners) remove();
      try {
        chrome.runtime.onMessage.removeListener(onExtensionMessage);
      } catch {
        // Cut off from the extension: nothing more reaches it anyway.
      }
      frame?.remove();
      frame = null;
      frameReady = false;
      mode = "hidden";
      shown = "";
      pendingMessage = null;
    },
  };
})();
