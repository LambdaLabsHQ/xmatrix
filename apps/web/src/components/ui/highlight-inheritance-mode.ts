/** Set on <html> where a descendant's selection and highlights take their style from an ancestor's. */
export const HIGHLIGHT_INHERITANCE_ATTRIBUTE = "data-highlight-inherit";

/**
 * Fallback rules for legacy engines where `::selection` / `::highlight()` do not inherit.
 * Injected dynamically ONLY when the probe below fails so modern browsers never pay the
 * universal right-to-left selector check on every style recalculation.
 */
const HIGHLIGHT_FALLBACK_CSS = [
  ".light .xmatrix-app :not(:where(.identity-avatar, .identity-avatar *))::selection{background:var(--local-human-selection-bg,oklch(0.3 0 0 / 0.18))}",
  "::highlight(page-find){background-color:color-mix(in oklch,var(--app-wood-panel-base,oklch(0.83 0.07 76)) 45%,transparent)}",
  "::highlight(page-find-current){background-color:color-mix(in oklch,var(--app-wood-panel-base,oklch(0.83 0.07 76)) 100%,var(--foreground) 12%)}",
  "::highlight(flow-discussion){background-color:color-mix(in oklch,var(--accent,oklch(0.62 0.16 250)) 26%,transparent)}",
  "::highlight(flow-cross-select){background-color:color-mix(in oklch,var(--accent,oklch(0.62 0.16 250)) 26%,transparent)}",
  ".site-page ::selection{color:var(--site-ink);background:oklch(0.82 0.085 75 / 0.34)}",
].join("");

/**
 * Run by the root layout before first paint. A `::selection` or `::highlight()`
 * rule that matches every element makes the browser work out one more style
 * for every element it styles: with the app's four such rules, a message row
 * mounted by a scroll cost five times its own style. Where highlights inherit,
 * globals.css names them once, on an ancestor; elsewhere this script injects
 * the every-element fallback sheet so modern engines never evaluate it.
 */
export const HIGHLIGHT_INHERITANCE_MODE_SCRIPT = `
  try {
    const rule = document.createElement("style");
    rule.textContent = "[data-highlight-probe]::selection{background-color:rgb(1,2,3)}";
    const probe = document.createElement("div");
    probe.setAttribute("data-highlight-probe", "");
    const inner = probe.appendChild(document.createElement("span"));
    document.documentElement.append(rule, probe);
    if (getComputedStyle(inner, "::selection").backgroundColor === "rgb(1, 2, 3)") {
      document.documentElement.setAttribute("${HIGHLIGHT_INHERITANCE_ATTRIBUTE}", "");
    } else {
      const fallback = document.createElement("style");
      fallback.setAttribute("data-highlight-fallback", "");
      fallback.textContent = ${JSON.stringify(HIGHLIGHT_FALLBACK_CSS)};
      document.head.appendChild(fallback);
    }
    rule.remove();
    probe.remove();
  } catch {}
`;
