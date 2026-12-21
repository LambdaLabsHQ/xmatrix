import type { AppConnectorProviderManifest } from "./app-connector-manifests.js";

// A native event source uses the same commands as installed connectors, but
// does not appear in the catalog of third-party apps to connect.
export const SPACE_CONNECTOR: AppConnectorProviderManifest = {
  id: "space",
  name: "Space",
  kind: "docs",
  status: "available",
  description: "Follow open Flows and open Memory Pages in this Space.",
  defaultPermission: "read",
  auth: { type: "api-token", scopes: [], secretRefs: [] },
  credentials: [],
  builtIn: true,
  events: {
    source: {
      label: "Source",
      description: "Open Flows or Memory Pages",
      pattern: "^(?:flows|pages)$",
      placeholder: "flows",
    },
    features: [
      {
        id: "updates",
        label: "Updates",
        description: "New Flows, titles, summaries, and open Memory Page updates",
      },
    ],
    defaultFeatures: ["updates"],
    ingress: false,
    singleSource: "flows",
  },
  actions: [
    {
      id: "subscribe",
      label: "Subscribe source",
      description: "Post Space events for a source (or * for all) into the current channel.",
      completion: { trailingDelimiter: ":" },
    },
    {
      id: "unsubscribe",
      label: "Unsubscribe source",
      description: "Stop posting Space events for a source into the current channel.",
      completion: { trailingDelimiter: ":" },
    },
  ],
};

export const SPACE_FLOW_SOURCE = `${SPACE_CONNECTOR.id}:${SPACE_CONNECTOR.events!.singleSource}`;
export const SPACE_PAGE_SOURCE = `${SPACE_CONNECTOR.id}:pages`;
