import { renderToStaticMarkup } from "react-dom/server.edge";
import { StartupShell } from "@/components/dashboard/workspace-channel-sidebar";

// No account data or request state is available at build time. The inline
// platform script hides the Web dock before the first native paint.
export const initialFrame = renderToStaticMarkup(<StartupShell showMobileTabDock />);
