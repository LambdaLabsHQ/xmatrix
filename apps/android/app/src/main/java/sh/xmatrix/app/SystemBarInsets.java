package sh.xmatrix.app;

import java.util.Locale;

record SystemBarInsets(int left, int top, int right, int bottom) {
  record EdgeToEdgeLayout(SystemBarInsets cssInsets, int nativeBottomPaddingPx) {
    /**
     * Converts physical pixel insets into CSS px (dp) custom properties so
     * WebView content can render truly edge-to-edge behind transparent system
     * bars while offsetting interactive chrome cleanly out of cutouts/bars.
     */
    String cssInsetsScript(float density) {
      float safeDensity = density > 0f ? density : 1f;
      int topDp = Math.max(0, Math.round(cssInsets.top() / safeDensity));
      int rightDp = Math.max(0, Math.round(cssInsets.right() / safeDensity));
      int bottomDp = Math.max(0, Math.round(cssInsets.bottom() / safeDensity));
      int leftDp = Math.max(0, Math.round(cssInsets.left() / safeDensity));
      return String.format(
        Locale.US,
        "(() => { const s = document.documentElement && document.documentElement.style; if (!s) return; "
          + "s.setProperty('--android-safe-area-top', '%dpx'); "
          + "s.setProperty('--android-safe-area-right', '%dpx'); "
          + "s.setProperty('--android-safe-area-bottom', '%dpx'); "
          + "s.setProperty('--android-safe-area-left', '%dpx'); })();",
        topDp,
        rightDp,
        bottomDp,
        leftDp
      );
    }
  }

  static SystemBarInsets resolve(
    int systemLeft,
    int systemTop,
    int systemRight,
    int systemBottom,
    int cutoutLeft,
    int cutoutTop,
    int cutoutRight,
    int cutoutBottom
  ) {
    return new SystemBarInsets(
      Math.max(systemLeft, cutoutLeft),
      Math.max(systemTop, cutoutTop),
      Math.max(systemRight, cutoutRight),
      Math.max(systemBottom, cutoutBottom)
    );
  }

  /**
   * Keeps the WebView full-bleed edge-to-edge behind transparent status/nav
   * bars by passing bar + cutout insets to CSS, while reserving native bottom
   * padding only when the soft keyboard (IME) is visible so inputs stay clear.
   */
  static EdgeToEdgeLayout resolveEdgeToEdge(
    int systemLeft,
    int systemTop,
    int systemRight,
    int systemBottom,
    int cutoutLeft,
    int cutoutTop,
    int cutoutRight,
    int cutoutBottom,
    int imeBottom
  ) {
    int safeImeBottom = Math.max(0, imeBottom);
    int cssBottom = safeImeBottom > 0 ? 0 : Math.max(systemBottom, cutoutBottom);
    SystemBarInsets cssInsets = new SystemBarInsets(
      Math.max(systemLeft, cutoutLeft),
      Math.max(systemTop, cutoutTop),
      Math.max(systemRight, cutoutRight),
      cssBottom
    );
    return new EdgeToEdgeLayout(cssInsets, safeImeBottom);
  }
}
