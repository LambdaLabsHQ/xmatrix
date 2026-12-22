import {
  buildConnectorEventManifestsJson,
  extractGmailEventDataJson,
  nornActionStatementJson,
  nornAppStoreConnectLibrary,
  nornGithubLibrary,
  nornGmailLibrary,
  nornXLibrary,
} from "#mbt/norn_core";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "@xmatrix/protocol";
import {
  readLibrary,
  type ConnectorActionSpec,
  type ConnectorEventSpec,
  type ConnectorManifest,
  type HostInterface,
  type Library,
} from "./vendor/norn/frontend/check/index";
import type { Value } from "./vendor/norn/runtime/value";
import { shieldJson, unshieldValue } from "./mbt-json";

/**
 * The command statement a program's action input stands for, as the
 * connector parses a Channel command: its target and its text.
 */
export function nornActionStatement(
  app: string,
  action: string,
  input: Value | null,
): { target: string; text: string } | { refusal: string } {
  const { json, shielded } = shieldJson(input);
  const parsed = JSON.parse(nornActionStatementJson(app, action, json)) as { target: string; text: string } | { refusal: string };
  return shielded ? unshieldValue(parsed) : parsed;
}

/** What a program can hear from and ask of each connected app: its event kinds and its actions. */
export const NORN_CONNECTOR_EVENT_MANIFESTS: readonly ConnectorManifest[] = JSON.parse(
  buildConnectorEventManifestsJson(JSON.stringify(APP_CONNECTOR_PROVIDER_MANIFESTS)),
) as ConnectorManifest[];

/** The actions a program can ask of a connected app provider (surfaced in `xmatrix connector list`). */
export function nornConnectorActionSpecs(providerId: string): readonly ConnectorActionSpec[] {
  return NORN_CONNECTOR_EVENT_MANIFESTS.find(manifest => manifest.app === providerId)?.actions ?? [];
}

/** Declared event kinds and fields for a connected app provider (surfaced in `xmatrix connector list`). */
export function nornConnectorEventSpecs(providerId: string): readonly ConnectorEventSpec[] {
  return NORN_CONNECTOR_EVENT_MANIFESTS.find(manifest => manifest.app === providerId)?.events ?? [];
}

/** Built-in `GitHub` application library built on the `Events` standard capability. */
export const NORN_GITHUB_LIBRARY: string = nornGithubLibrary();
/** Built-in `Gmail` application library built on the `Events` standard capability. */
export const NORN_GMAIL_LIBRARY: string = nornGmailLibrary();
/** Built-in `X` application library built on the `Actions` standard capability. */
export const NORN_X_LIBRARY: string = nornXLibrary();
/** Built-in `AppStoreConnect` application library built on the `Events` standard capability. */
export const NORN_APP_STORE_CONNECT_LIBRARY: string = nornAppStoreConnectLibrary();

export const BUILTIN_NORN_LIBRARY_SOURCES: Readonly<Record<string, string>> = {
  GitHub: NORN_GITHUB_LIBRARY,
  Gmail: NORN_GMAIL_LIBRARY,
  X: NORN_X_LIBRARY,
  AppStoreConnect: NORN_APP_STORE_CONNECT_LIBRARY,
};

/** Checks and returns all built-in application libraries against `host` and `NORN_CONNECTOR_EVENT_MANIFESTS`. */
export function loadBuiltinNornLibraries(host: HostInterface): Readonly<Record<string, Library>> {
  const result: Record<string, Library> = {};
  for (const [name, source] of Object.entries(BUILTIN_NORN_LIBRARY_SOURCES)) {
    const lib = readLibrary(source, `${name}.norn`, host, { name, manifests: NORN_CONNECTOR_EVENT_MANIFESTS });
    if (!lib.ok) {
      throw new Error(`Built-in Norn library ${name} failed to check: ${lib.diagnostics.map(d => d.message).join("; ")}`);
    }
    result[name] = lib;
  }
  return result;
}

/**
 * Extracts structured Gmail metadata (`to`, `subject`, `from`) from an
 * owner-authorized auto-read rendering for internal `Events` filtering.
 */
export function extractGmailEventData(
  messageId: string,
  mailboxAddress: string,
  privateDetail?: string,
): { messageId: string; to: string[]; subject: string; from: string } {
  return JSON.parse(
    extractGmailEventDataJson(messageId, mailboxAddress, privateDetail !== undefined, privateDetail ?? ""),
  ) as { messageId: string; to: string[]; subject: string; from: string };
}
