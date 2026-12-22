import {
  eventConnectorManifests as mbtEventConnectorManifests,
  googleIdentityScopes as mbtGoogleIdentityScopes,
  type MbtConnectorManifest,
} from "#mbt/connector_manifests";
import type {
  AppConnectorProviderId,
  AppConnectorProviderKind,
  AppConnectorProviderStatus,
  CommandCompletionArgumentSchema,
  CommandCompletionDelimiter,
} from "./authority.js";
import type { AppConnectorProviderManifest, ConnectorResultPreview } from "./app-connector-manifests.js";

export { SPACE_CONNECTOR, SPACE_FLOW_SOURCE, SPACE_PAGE_SOURCE } from "./space-connector.js";

function hydrateManifest(m: MbtConnectorManifest): AppConnectorProviderManifest {
  return {
    id: m.id as AppConnectorProviderId,
    ...(m.builtIn ? { builtIn: true as const } : {}),
    name: m.name,
    kind: m.kind as AppConnectorProviderKind,
    status: m.status as AppConnectorProviderStatus,
    description: m.description,
    ...(m.defaultPermission !== undefined
      ? { defaultPermission: m.defaultPermission as "read" | "ask" | "write" }
      : {}),
    ...(m.resultRetentionDays !== undefined ? { resultRetentionDays: m.resultRetentionDays } : {}),
    ...(m.resultPreview !== undefined ? { resultPreview: m.resultPreview as ConnectorResultPreview } : {}),
    auth: {
      type: m.auth.authType as "oauth" | "api-token",
      scopes: [...m.auth.scopes],
      secretRefs: [...m.auth.secretRefs],
      ...(m.auth.capabilities !== undefined
        ? {
            capabilities: m.auth.capabilities.map((c) => ({
              id: c.id,
              label: c.label,
              description: c.description,
              scopes: [...c.scopes],
            })),
          }
        : {}),
    },
    ...(m.connectionMetadata !== undefined
      ? {
          connectionMetadata: m.connectionMetadata.map((f) => ({
            id: f.id,
            label: f.label,
            description: f.description,
            ...(f.required ? { required: true } : {}),
            ...(f.placeholder !== undefined ? { placeholder: f.placeholder } : {}),
            ...(f.pattern !== undefined ? { pattern: f.pattern } : {}),
            ...(f.valueType !== undefined ? { valueType: f.valueType as "string" | "string-list" } : {}),
            ...(f.maxItems !== undefined ? { maxItems: f.maxItems } : {}),
            ...(f.itemMaxLength !== undefined ? { itemMaxLength: f.itemMaxLength } : {}),
          })),
        }
      : {}),
    ...(m.oauth !== undefined
      ? {
          oauth: {
            authorizeUrl: m.oauth.authorizeUrl,
            tokenUrl: m.oauth.tokenUrl,
            scopes: [...m.oauth.scopes],
            ...(m.oauth.scopeSeparator !== undefined
              ? { scopeSeparator: m.oauth.scopeSeparator as " " | "," }
              : {}),
            ...(m.oauth.tokenRequest !== undefined
              ? { tokenRequest: m.oauth.tokenRequest as "form" | "json" }
              : {}),
            ...(m.oauth.clientAuth !== undefined
              ? { clientAuth: m.oauth.clientAuth as "body" | "basic" }
              : {}),
            ...(m.oauth.pkce !== undefined ? { pkce: m.oauth.pkce as "S256" } : {}),
            ...(m.oauth.stateLimit !== undefined ? { stateLimit: m.oauth.stateLimit } : {}),
            tokenField: m.oauth.tokenField,
            ...(m.oauth.extraAuthorizeParams !== undefined
              ? {
                  extraAuthorizeParams: Object.fromEntries(
                    m.oauth.extraAuthorizeParams.map((p) => [p.key, p.value]),
                  ),
                }
              : {}),
            ...(m.oauth.flow !== undefined
              ? { flow: m.oauth.flow as "vercel-integration" | "composio" | "stripe-app" }
              : {}),
          },
        }
      : {}),
    ...(m.credentials !== undefined
      ? {
          credentials: m.credentials.map((c) => ({
            id: c.id,
            label: c.label,
            description: c.description,
            ...(c.generated ? { generated: true } : {}),
            ...(c.managed ? { managed: true } : {}),
            ...(c.required ? { required: true } : {}),
            ...(c.signIn !== undefined ? { signIn: c.signIn as "appstoreconnect" } : {}),
            ...(c.plain ? { plain: true } : {}),
            ...(c.verify !== undefined ? { verify: c.verify } : {}),
          })),
        }
      : {}),
    ...(m.events !== undefined
      ? {
          events: {
            ...(m.events.ingressDisabled ? { ingress: false as const } : {}),
            ...(m.events.singleSource !== undefined ? { singleSource: m.events.singleSource } : {}),
            source: {
              label: m.events.source.label,
              description: m.events.source.description,
              pattern: m.events.source.pattern,
              placeholder: m.events.source.placeholder,
            },
            features: m.events.features.map((f) => ({
              id: f.id,
              label: f.label,
              description: f.description,
            })),
            defaultFeatures: [...m.events.defaultFeatures],
          },
        }
      : {}),
    actions: m.actions.map((a) => ({
      id: a.id,
      label: a.label,
      description: a.description,
      ...(a.requiredCapabilities !== undefined
        ? { requiredCapabilities: [...a.requiredCapabilities] }
        : {}),
      ...(a.effect !== undefined ? { effect: a.effect as "read" | "write" } : {}),
      ...(a.resultPreview !== undefined
        ? { resultPreview: a.resultPreview as ConnectorResultPreview }
        : {}),
      ...(a.usage !== undefined ? { usage: a.usage } : {}),
      ...(a.completion !== undefined
        ? {
            completion: {
              ...(a.completion.trailingDelimiter !== undefined
                ? { trailingDelimiter: a.completion.trailingDelimiter as CommandCompletionDelimiter }
                : {}),
              ...(a.completion.arguments !== undefined
                ? {
                    arguments: {
                      id: a.completion.arguments.id,
                      label: a.completion.arguments.label,
                      source: a.completion.arguments.source as CommandCompletionArgumentSchema["source"],
                      trailingDelimiter: (a.completion.arguments.trailingDelimiter ??
                        " ") as CommandCompletionDelimiter,
                      ...(a.completion.arguments.next !== undefined
                        ? {
                            next: {
                              id: a.completion.arguments.next.id,
                              label: a.completion.arguments.next.label,
                              source: a.completion.arguments.next
                                .source as CommandCompletionArgumentSchema["source"],
                              trailingDelimiter: (a.completion.arguments.next.trailingDelimiter ??
                                " ") as CommandCompletionDelimiter,
                            },
                          }
                        : {}),
                    },
                  }
                : {}),
            },
          }
        : {}),
    })),
  };
}

/** Google sign-ins also name the account they reached (its address), shown on the connection's page. */
export const GOOGLE_IDENTITY_SCOPES: readonly ["openid", "https://www.googleapis.com/auth/userinfo.email"] =
  mbtGoogleIdentityScopes() as unknown as readonly ["openid", "https://www.googleapis.com/auth/userinfo.email"];

export const EVENT_CONNECTOR_MANIFESTS: AppConnectorProviderManifest[] =
  mbtEventConnectorManifests().map(hydrateManifest);

export function hydrateAppConnectorManifest(m: unknown): AppConnectorProviderManifest {
  return hydrateManifest(m as MbtConnectorManifest);
}
