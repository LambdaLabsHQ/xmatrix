import {
  DESKTOP_SIDEBAR_MAX_WIDTH_PX, DESKTOP_SIDEBAR_MIN_WIDTH_PX, DESKTOP_SIDEBAR_WIDTH_STORAGE_KEY,
} from "@/components/dashboard/workspace-shell-constants";
import { OVERLAY_SCROLLBARS_MODE_SCRIPT } from "@/components/ui/overlay-scrollbars-mode";
import { HIGHLIGHT_INHERITANCE_MODE_SCRIPT } from "@/components/ui/highlight-inheritance-mode";
import { browserBackEntryScript } from "@/components/dashboard/browser-back-entry-script";

export const themeScript = `
    (() => {
      try {
        /* Wood is the single fixed application material. */
        const theme = "wood";
        document.documentElement.setAttribute("data-app-theme", theme);
        document.documentElement.classList.remove("light", "dark");
        document.documentElement.classList.add("light");
        document.documentElement.style.colorScheme = "light";
        const desktopPlatform = window.xmatrixDesktop && (window.xmatrixDesktop.platform || (window.xmatrixDesktop.client === "ios" ? "ios" : ""));
        if (desktopPlatform) document.documentElement.setAttribute("data-desktop-platform", desktopPlatform);
      } catch {
        document.documentElement.setAttribute("data-app-theme", "wood");
        document.documentElement.classList.add("light");
        document.documentElement.style.colorScheme = "light";
      }
    })();
    ${OVERLAY_SCROLLBARS_MODE_SCRIPT}
    ${HIGHLIGHT_INHERITANCE_MODE_SCRIPT}
    ${browserBackEntryScript}
  `;

// Restore the anonymous frame's column before the stylesheet can paint.
// Only a bounded number reaches CSS, even if storage is corrupt.
export const sidebarWidthScript = `(() => {
  try {
    const saved = localStorage.getItem(${JSON.stringify(DESKTOP_SIDEBAR_WIDTH_STORAGE_KEY)});
    if (!saved?.trim() || !Number.isFinite(Number(saved))) return;
    const width = Math.max(${DESKTOP_SIDEBAR_MIN_WIDTH_PX}, Math.min(${DESKTOP_SIDEBAR_MAX_WIDTH_PX}, Math.round(Number(saved))));
    document.documentElement.style.setProperty("--app-launch-sidebar-width", width + "px");
  } catch {}
})();`;
