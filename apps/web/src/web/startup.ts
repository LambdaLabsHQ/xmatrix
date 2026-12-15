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
