import { pageGitHubFileReadGate } from "@xmatrix/core-mbt";
import {
  gitHubFileReferenceHref,
  gitHubFileReferences,
  parseGitHubFileReference,
  SettledCache,
} from "@xmatrix/protocol";
import { readGitHubFile, type GitHubFileContent } from "./app-connectors";
import { findAppConnection as defaultFindAppConnection, type findAppConnection as FindAppConnection } from "./apps";
import type { HubContext } from "./route-helpers";
import type { Env } from "./types";

const GITHUB_FILE_CACHE_MS = 60_000;
const githubFiles = new SettledCache<string, GitHubFileContent>(200);

export type EmbeddedGitHubFileReadOutcome =
  | { readonly ok: true; readonly file: GitHubFileContent }
  | {
      readonly ok: false;
      readonly status: 400 | 404 | 409;
      readonly error: string;
      readonly code: "invalid_request" | "page_github_file_not_referenced" | "github_connection_required";
    };

export interface ReadEmbeddedGitHubFileDeps {
  readonly findAppConnection: typeof FindAppConnection;
  readonly readGitHubFile?: typeof readGitHubFile;
}

/**
 * Shared read-through gate for `xmatrix:github-file/…` embeds across both
 * Memory (Pages) and Flow (Channels): only reads a file referenced in the
 * live document body, through this Space's GitHub connection, never copied.
 */
export async function readEmbeddedGitHubFile(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly actorUserId: string;
    readonly documentBody: string;
    readonly rawHref: string;
    readonly containerLabel?: "page" | "message";
  },
  deps: ReadEmbeddedGitHubFileDeps,
): Promise<EmbeddedGitHubFileReadOutcome> {
  const reference = parseGitHubFileReference(input.rawHref);
  const href = reference ? gitHubFileReferenceHref(reference) : "";
  const isReferenced = reference ? gitHubFileReferences(input.documentBody).includes(href) : false;
  const preGate = pageGitHubFileReadGate({
    hasValidRef: reference !== null,
    isReferenced,
    hasConfiguredConnection: true,
  });
  if (preGate === "deny_invalid_ref") {
    return { ok: false, status: 400, error: "href is not a GitHub file embed", code: "invalid_request" };
  }
  if (preGate === "deny_not_referenced") {
    const container = input.containerLabel === "message" ? "message" : "page";
    return {
      ok: false,
      status: 404,
      error: `The ${container} does not embed this file`,
      code: "page_github_file_not_referenced",
    };
  }
  const connection = await deps.findAppConnection(env, {
    spaceId: input.spaceId,
    providerId: "github",
    actorUserId: input.actorUserId,
  });
  const finalGate = pageGitHubFileReadGate({
    hasValidRef: true,
    isReferenced: true,
    hasConfiguredConnection: Boolean(connection && connection.status === "configured"),
  });
  if (finalGate === "deny_connection_required") {
    return {
      ok: false,
      status: 409,
      error: "Connect GitHub for this Space to show embedded files",
      code: "github_connection_required",
    };
  }
  const [owner, repo] = reference!.repository.split("/") as [string, string];
  const fetchFile = deps.readGitHubFile ?? readGitHubFile;
  const read = () => fetchFile(env, connection!, { owner, repo, path: reference!.path, ref: reference!.ref });
  // A changed installation/grant must not reuse the old connection's content.
  const file = Number.isSafeInteger(connection!.version) && connection!.version! > 0
    ? await githubFiles.read(`${connection!.id}\u0000${connection!.version}\u0000${href}`, GITHUB_FILE_CACHE_MS, read)
    : await read();
  return { ok: true, file };
}

/** Route-level wrapper around `readEmbeddedGitHubFile` shared by Page and Channel embeds. */
export async function embeddedGitHubFileRouteResponse(
  c: HubContext,
  input: {
    readonly spaceId: string;
    readonly actorUserId: string;
    readonly documentBody: string;
    readonly containerLabel: "page" | "message";
  },
): Promise<GitHubFileContent | Response> {
  const outcome = await readEmbeddedGitHubFile(c.env, {
    ...input,
    rawHref: c.req.query("href") ?? "",
  }, { findAppConnection: defaultFindAppConnection });
  if (!outcome.ok) return c.json({ error: outcome.error, code: outcome.code }, outcome.status);
  return outcome.file;
}
