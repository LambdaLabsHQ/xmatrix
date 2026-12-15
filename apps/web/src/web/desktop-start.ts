import { getDesktopBridge } from "@/lib/desktop/bridge";
import { nativeSessionRead } from "@/lib/desktop/session-read";
import { extensionEmbedParent } from "@/lib/extension-embed-origins";

// Served only on app routes. Start the normal desktop read while React and
// the workspace download. AuthProvider still owns all session decisions.
if (getDesktopBridge()?.client === "desktop" && !extensionEmbedParent() &&
    (!process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN?.trim() || Reflect.get(window, "__xmatrixDisableMockAuth"))) {
  nativeSessionRead.start();
}
