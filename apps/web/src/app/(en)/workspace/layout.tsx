import { AppPreparationGate } from "@/components/app-preparation/app-preparation-gate";
import { HubPreconnect } from "@/components/app-preparation/hub-preconnect";

import WorkspaceAppShell from "@/components/dashboard/workspace-app-shell";

export default function Workspace() {
  return (
    <>
      <HubPreconnect />
      <AppPreparationGate><WorkspaceAppShell /></AppPreparationGate>
    </>
  );
}
