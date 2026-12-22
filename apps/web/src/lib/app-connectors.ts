import {
  getConnectorAgentUseCases,
  groupConnectorIndices,
  orderConnectorIndices,
} from "#mbt/lib_core";
import {
  APP_CONNECTOR_PROVIDER_MANIFESTS,
  type AppConnectorProviderManifest,
} from "@xmatrix/protocol";

export type AppConnectorManifest = AppConnectorProviderManifest & {
  agentUseCases: string[];
};

export const APP_CONNECTORS: AppConnectorManifest[] = APP_CONNECTOR_PROVIDER_MANIFESTS.map((connector) => ({
  ...connector,
  agentUseCases: [...getConnectorAgentUseCases(connector.id)],
}));

/* The Apps list puts what asks for the reader's hand first, then what already
   works, then what could still be connected; names run alphabetically inside
   each group so an app is found where its name says. */
export function orderConnectorsForList<T extends Pick<AppConnectorProviderManifest, "id" | "name" | "status">>(
  connectors: readonly T[],
  connections: readonly { providerId: string; status: string }[],
): T[] {
  const indices = orderConnectorIndices(
    connectors.map((c) => ({ id: c.id, name: c.name, status: c.status, kind: "" })),
    connections.map((c) => ({ providerId: c.providerId, status: c.status })),
  );
  return indices.map((idx) => connectors[idx]!);
}

export interface ConnectorListGroup<T> {
  title: string;
  connectors: T[];
  /** The same rows split by what the apps do, each under its own subheading. */
  categories?: { title: string; connectors: T[] }[];
}

/**
 * The Apps list's sections, one per connection state in `orderConnectorsForList`
 * order: what needs the reader's hand, what works, what was disconnected, what
 * could still be connected (split by category), then what is not available
 * yet. Empty sections and categories are left out.
 */
export function groupConnectorsForList<T extends Pick<AppConnectorProviderManifest, "id" | "name" | "status" | "kind">>(
  connectors: readonly T[],
  connections: readonly { providerId: string; status: string }[],
): ConnectorListGroup<T>[] {
  const groups = groupConnectorIndices(
    connectors.map((c) => ({ id: c.id, name: c.name, status: c.status, kind: c.kind })),
    connections.map((c) => ({ providerId: c.providerId, status: c.status })),
  );
  return groups.map((group) => ({
    title: group.title,
    connectors: group.indices.map((idx) => connectors[idx]!),
    ...(group.hasCategories
      ? {
          categories: group.categories.map((cat) => ({
            title: cat.title,
            connectors: cat.indices.map((idx) => connectors[idx]!),
          })),
        }
      : {}),
  }));
}
