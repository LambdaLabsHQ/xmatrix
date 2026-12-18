import { memo } from "react";
import { AppPreparationGate, WorkspaceReload } from "@/components/app-preparation/app-preparation-gate";
import { HubPreconnect } from "@/components/app-preparation/hub-preconnect";

import WorkspaceAppShell from "@/components/dashboard/workspace-app-shell";

export default memo(function Workspace() {
  return (
    <>
      <HubPreconnect />
      <WorkspaceReload />
      <AppPreparationGate><WorkspaceAppShell /></AppPreparationGate>
    </>
  );
});
