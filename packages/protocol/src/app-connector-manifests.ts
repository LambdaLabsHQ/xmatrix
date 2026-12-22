import {
  appConnectorProviderManifests as mbtAppConnectorProviderManifests,
  connectorResultPreviewOf as mbtConnectorResultPreviewOf,
  githubDefaultRepositoryFeatures as mbtGitHubDefaultRepositoryFeatures,
  githubRepositoryFeatureLabel as mbtGitHubRepositoryFeatureLabel,
  githubRepositoryFeatures as mbtGitHubRepositoryFeatures,
  githubRequiredCapabilities as mbtGitHubRequiredCapabilities,
  normalizeSentryPublicIntegrationScopesJson as mbtNormalizeSentryPublicIntegrationScopesJson,
} from "#mbt/connector_manifests";
import type {
  AppConnectorProviderId,
  AppConnectorProviderKind,
  AppConnectorProviderStatus,
  CommandCompletionArgumentSchema,
  CommandCompletionDelimiter,
} from "./authority.js";
import { EVENT_CONNECTOR_MANIFESTS, hydrateAppConnectorManifest } from "./app-connector-event-manifests.js";
import { encodeMbtSentinelJson } from "./plain-record.js";
import { SPACE_CONNECTOR } from "./space-connector.js";

/** Canonical space-separated scope string when `value` matches an allowed Sentry Public Integration scope set. */
export function normalizeSentryPublicIntegrationScopes(value: unknown): string | undefined {
  return mbtNormalizeSentryPublicIntegrationScopesJson(encodeMbtSentinelJson(value));
}

/**
 * What a Channel shows of a connector result right after the command that asked for it, before a
 * reader hovers it for the whole result: its title (first meaningful line), its first few lines, a
 * one-line excerpt, or only how it ended.
 */
export type ConnectorResultPreview = "title" | "lines" | "excerpt" | "status";

export interface AppConnectorProviderManifest {
  id: AppConnectorProviderId;
  /** Provided by the workspace itself, without external credentials or installation. */
  builtIn?: true;
  name: string;
  kind: AppConnectorProviderKind;
  status: AppConnectorProviderStatus;
  description: string;
  /** One connection-wide default; an admin may choose read, ask or write. */
  defaultPermission?: "read" | "ask" | "write";
  /**
   * Days the provider's terms let its results stay stored (Google Cloud's
   * Access Tools terms: at most 30, and nothing once disconnected). Its
   * receipts, inbound events, execution summaries and private originals are
   * deleted at that age, and at once when the connection is disconnected.
   */
  resultRetentionDays?: number;
  /** How a Channel previews this provider's results beside the command; an action may override it. */
  resultPreview?: ConnectorResultPreview;
  auth: {
    type: "oauth" | "api-token";
    scopes: string[];
    secretRefs: string[];
    capabilities?: Array<{
      id: string;
      label: string;
      description: string;
      scopes: string[];
    }>;
  };
  connectionMetadata?: Array<{
    id: string;
    label: string;
    description: string;
    required?: boolean;
    placeholder?: string;
    pattern?: string;
    /** Defaults to string. string-list stores a bounded string array (not encoded text). */
    valueType?: "string" | "string-list";
    /** Max items when valueType is string-list. Defaults to 32. */
    maxItems?: number;
    /** Max length per list item when valueType is string-list. Defaults to 80. */
    itemMaxLength?: number;
  }>;
  oauth?: {
    authorizeUrl: string;
    tokenUrl: string;
    scopes: string[];
    scopeSeparator?: " " | ",";
    /** How the code is exchanged: form-encoded or JSON body. */
    tokenRequest?: "form" | "json";
    /** Client credentials in the body (default) or as HTTP Basic auth. */
    clientAuth?: "body" | "basic";
    /** Confidential providers that require a server-held S256 proof. */
    pkce?: "S256";
    stateLimit?: number;
    tokenField: string;
    extraAuthorizeParams?: Record<string, string>;
    flow?: "vercel-integration" | "composio" | "stripe-app";
  };
  credentials?: Array<{
    id: string;
    label: string;
    description: string;
    generated?: boolean;
    /** Written only by the Hub itself (OAuth tokens); never shown, minted, or typed. */
    managed?: boolean;
    required?: boolean;
    signIn?: "appstoreconnect";
    plain?: boolean;
    verify?: string;
  }>;
  events?: {
    /** False when the Hub produces the events itself, so there is no ingress URL to paste into the provider. */
    ingress?: false;
    /** For a single source, * and its explicit name identify the same relation. */
    singleSource?: string;
    source: { label: string; description: string; pattern: string; placeholder: string };
    features: Array<{ id: string; label: string; description: string }>;
    defaultFeatures: string[];
  };
  actions: Array<{
    id: string;
    label: string;
    description: string;
    requiredCapabilities?: string[];
    effect?: "read" | "write";
    /** How a Channel previews this action's result beside the command (`connectorResultPreviewOf`). */
    resultPreview?: ConnectorResultPreview;
    /** How to write the command after `@<provider>:<action>`, shown in completion and help. */
    usage?: string;
    completion?: {
      trailingDelimiter?: CommandCompletionDelimiter;
      arguments?: CommandCompletionArgumentSchema;
    };
  }>;
}

/* The repository-subscription vocabulary. The Hub matches webhook events onto
   these names and the web app offers them as the per-channel subscription
   controls, so both sides have to read the same list. */
export const GITHUB_REPOSITORY_FEATURES: readonly [
  "issues",
  "pulls",
  "comments",
  "reviews",
  "commits",
  "checks",
  "status",
  "releases",
  "code-scanning",
] = mbtGitHubRepositoryFeatures() as unknown as readonly [
  "issues",
  "pulls",
  "comments",
  "reviews",
  "commits",
  "checks",
  "status",
  "releases",
  "code-scanning",
];

export type GitHubRepositoryFeature = (typeof GITHUB_REPOSITORY_FEATURES)[number];

export const GITHUB_REPOSITORY_FEATURE_LABELS: Record<GitHubRepositoryFeature, string> = Object.fromEntries(
  GITHUB_REPOSITORY_FEATURES.map((feature) => [feature, mbtGitHubRepositoryFeatureLabel(feature) ?? feature]),
) as Record<GitHubRepositoryFeature, string>;

/** The feature set `@github:subscribe:<owner>/<repo>` applies when none is named. */
export const GITHUB_DEFAULT_REPOSITORY_FEATURES: readonly GitHubRepositoryFeature[] =
  mbtGitHubDefaultRepositoryFeatures() as unknown as readonly GitHubRepositoryFeature[];

/** Connection capabilities a feature cannot be delivered without. */
export function githubRequiredCapabilities(
  features: readonly GitHubRepositoryFeature[],
): string[] {
  return [...mbtGitHubRequiredCapabilities(features)];
}

export const APP_CONNECTOR_PROVIDER_MANIFESTS: AppConnectorProviderManifest[] = [
  hydrateAppConnectorManifest(mbtAppConnectorProviderManifests()[0]!),
  ...EVENT_CONNECTOR_MANIFESTS,
];

/** Includes native sources for Channel commands and subscription display. */
export const CONNECTOR_MANIFESTS: AppConnectorProviderManifest[] = [
  ...APP_CONNECTOR_PROVIDER_MANIFESTS,
  SPACE_CONNECTOR,
];
export const CONNECTOR_MANIFESTS_BY_ID: ReadonlyMap<string, AppConnectorProviderManifest> = new Map(
  CONNECTOR_MANIFESTS.map((manifest) => [manifest.id, manifest]),
);

/**
 * The preview a result of `providerId`'s `actionId` gets: the action's own, else its provider's,
 * else the first lines of what a read returned and the title of what a write did.
 */
export function connectorResultPreviewOf(providerId: string, actionId: string): ConnectorResultPreview {
  return mbtConnectorResultPreviewOf(providerId, actionId) as ConnectorResultPreview;
}
