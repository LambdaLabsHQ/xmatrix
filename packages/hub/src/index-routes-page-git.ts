import { namedPageBody, PageControlError, PostgresPageRepository } from "@xmatrix/db";
import type { Hono } from "hono";
import type { AuthUser } from "./auth";
import { appOrigin } from "./deployment-origins";
import { requireAuth } from "./index-shared";
import { pageRepositoryOptions } from "./page-blocks-flag";
import {
  buildPageHistory,
  commitFiles,
  commitParents,
  concatBytes,
  pagePaths,
  pktLine,
  readPack,
  writePack,
  type GitObject,
} from "./page-git";
import { frontmatterTitle, isReservedFile, splitFrontmatter, unlinkPages } from "./page-okf";
import { sessionCall, sessionPrincipal } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { hubRouter, NO_STORE, type HubContext } from "./route-helpers";
import { authorityFailure, runPrincipalOf } from "./run-principal";
import type { Env } from "./types";

const ZERO = "0".repeat(40);
const MAIN = "refs/heads/main";
const decoder = new TextDecoder("utf-8", { fatal: true });

class Refused extends Error {}

function repository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-git", statementTimeoutMs: 20_000,
    transactionTimeoutMs: 30_000, lockTimeoutMs: 2_000,
  }), pageRepositoryOptions(env));
}

async function reader(c: HubContext): Promise<AuthUser> {
  const header = c.req.header("authorization") ?? "";
  const basic = /^Basic\s+(.+)$/iu.exec(header);
  let authorization = header;
  if (basic) {
    const decoded = atob(basic[1]!.trim());
    authorization = `Bearer ${decoded.slice(decoded.indexOf(":") + 1)}`;
  }
  return requireAuth(new Request(c.req.url, { headers: { authorization } }), c.env);
}

const spaceOf = (c: HubContext) => c.req.param("space")!.replace(/\.git$/u, "");

async function history(env: Env, spaceId: string, authUser: AuthUser) {
  const view = await repository(env).gitView({ requestId: crypto.randomUUID(), spaceId, principal: runPrincipalOf(authUser) });
  const pages = `${appOrigin(env)}/app/${encodeURIComponent(spaceId)}/pages?page=`;
  return {
    view,
    ...(await buildPageHistory(view.pages, view.revisions, {
      heading: view.spaceName, resource: (pageId) => `${pages}${encodeURIComponent(pageId)}`,
    })),
  };
}

function failure(c: HubContext, error: unknown): Response {
  if (error instanceof Error && error.name === "AuthFailure") {
    return new Response("Sign in with an xMatrix token as the password\n", {
      status: 401, headers: { "www-authenticate": 'Basic realm="xMatrix pages"', "content-type": "text/plain" },
    });
  }
  if (error instanceof PageControlError && error.status === 404) return new Response("Not found\n", { status: 404 });
  return authorityFailure(c, error);
}

function advertise(service: string, head: string | null, capabilities: string): Uint8Array<ArrayBuffer> {
  const refs = head
    ? [pktLine(`${head} ${service === "git-upload-pack" ? "HEAD" : MAIN}\0${capabilities}\n`),
      ...(service === "git-upload-pack" ? [pktLine(`${head} ${MAIN}\n`)] : [])]
    : [pktLine(`${ZERO} capabilities^{}\0${capabilities}\n`)];
  return concatBytes([pktLine(`# service=${service}\n`), pktLine(null), ...refs, pktLine(null)]);
}

function readCommands(body: Uint8Array): { commands: Array<{ from: string; to: string; ref: string }>; pack: Uint8Array } {
  const commands: Array<{ from: string; to: string; ref: string }> = [];
  let at = 0;
  for (;;) {
    const length = Number.parseInt(new TextDecoder().decode(body.subarray(at, at + 4)), 16);
    if (!Number.isFinite(length)) throw new Error("malformed request");
    if (length === 0) { at += 4; break; }
    const [from, to, ref] = new TextDecoder().decode(body.subarray(at + 4, at + length)).split("\0")[0]!.trim().split(" ");
    commands.push({ from: from!, to: to!, ref: ref! });
    at += length;
  }
  return { commands, pack: body.subarray(at) };
}

function titleOf(frontmatter: string | null, path: string): string {
  return (frontmatterTitle(frontmatter) || path.split("/").at(-1)!.replace(/\.md$/u, "")).slice(0, 200);
}

async function applyPush(
  env: Env,
  spaceId: string,
  authUser: AuthUser,
  current: Awaited<ReturnType<typeof history>>,
  to: string,
  objects: Map<string, GitObject>,
): Promise<void> {
  const lookup = (sha: string) => objects.get(sha) ?? current.objects.get(sha);
  for (let commit = to; commit !== current.head;) {
    const parents = commitParents(commit, lookup);
    if (parents.length > 1) throw new Refused("merge commits are not accepted; rebase onto the pages");
    if (parents.length === 0) {
      if (current.head) throw new Refused("the push does not build on the pages; pull first");
      break;
    }
    commit = parents[0]!;
  }
  const concepts = (files: Map<string, Uint8Array>) => new Map([...files].filter(([path]) => !isReservedFile(path)));
  const before = concepts(current.head ? commitFiles(current.head, lookup) : new Map<string, Uint8Array>());
  const after = concepts(commitFiles(to, lookup));
  const pageByFile = new Map([...pagePaths(current.view.pages)].map(([pageId, place]) => [place.file, pageId]));
  const heads = new Map<string, number>();
  for (const revision of current.view.revisions) {
    heads.set(revision.pageId, Math.max(heads.get(revision.pageId) ?? 0, revision.revision));
  }
  const text = (path: string, bytes: Uint8Array) => {
    if (!path.endsWith(".md")) throw new Refused(`${path}: only Markdown pages can be pushed`);
    try { return decoder.decode(bytes); } catch { throw new Refused(`${path}: pages are UTF-8 text`); }
  };
  for (const path of before.keys()) {
    if (!after.has(path)) throw new Refused(`${path}: remove or move pages in xMatrix, not by a push`);
  }
  const edits: Array<{ pageId: string; path: string; body: string }> = [];
  const creations: Array<{ path: string; frontmatter: string | null; body: string }> = [];
  for (const [path, bytes] of after) {
    const previous = before.get(path);
    if (previous && previous.length === bytes.length && previous.every((byte, index) => byte === bytes[index])) continue;
    const pushed = splitFrontmatter(text(path, bytes));
    const pageId = pageByFile.get(path);
    if (pageId) {
      if (pushed.frontmatter !== (previous ? splitFrontmatter(text(path, previous)).frontmatter : null)) {
        throw new Refused(`${path}: xMatrix writes the frontmatter; rename pages in xMatrix and edit only the text`);
      }
      edits.push({ pageId, path, body: pushed.body });
    } else creations.push({ path, ...pushed });
  }
  const pages = repository(env);
  const principal = runPrincipalOf(authUser);
  const created: Array<{ pageId: string; path: string; title: string; pushed: string; body: string; revision: number }> = [];
  const create = async (path: string, parentPageId: string | null, title: string, pushed: string) => {
    const body = namedPageBody(unlinkPages(pushed, path, pageByFile), title);
    const { page } = await pages.create({ requestId: crypto.randomUUID(), spaceId, principal, parentPageId, title, body });
    pageByFile.set(path, page.pageId);
    created.push({ pageId: page.pageId, path, title, pushed, body, revision: page.headRevision });
    return page.pageId;
  };
  const dirPage = async (dir: string): Promise<string | null> => {
    if (dir === "") return null;
    const file = `${dir.slice(0, -1)}.md`;
    const owner = pageByFile.get(file);
    if (owner) return owner;
    const name = dir.slice(0, -1).split("/").at(-1)!;
    return create(file, await dirPage(dir.slice(0, dir.slice(0, -1).lastIndexOf("/") + 1)), name, `# ${name}\n`);
  };
  const ordered = creations.sort(
    (a, b) => a.path.split("/").length - b.path.split("/").length || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
  );
  for (const creation of ordered) {
    if (pageByFile.has(creation.path)) throw new Refused(`${creation.path}: a page already has this file`);
    await create(
      creation.path,
      await dirPage(creation.path.slice(0, creation.path.lastIndexOf("/") + 1)),
      titleOf(creation.frontmatter, creation.path),
      creation.body,
    );
  }
  const commitEdit = async (pageId: string, path: string, baseRevision: number | undefined, body: string) => {
    const response = await sessionCall(env, spaceId, pageId, "/internal/edit", {
      principal: sessionPrincipal(authUser), baseRevision, body, conversationIds: [],
    });
    if (!response.ok) {
      const refusal = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Refused(`${path}: ${refusal.error ?? "edit refused"}`);
    }
  };
  for (const page of created) {
    const body = namedPageBody(unlinkPages(page.pushed, page.path, pageByFile), page.title);
    if (body !== page.body) await commitEdit(page.pageId, page.path, page.revision, body);
  }
  for (const edit of edits) {
    await commitEdit(edit.pageId, edit.path, heads.get(edit.pageId), unlinkPages(edit.body, edit.path, pageByFile));
  }
}

export function registerPageGitRoutes(app: Hono<{ Bindings: Env }>): void {
  const routes = hubRouter(app, { errors: failure });

  routes.get("/git/:space/info/refs", {}, async ({ c }) => {
    const service = c.req.query("service");
    if (service !== "git-upload-pack" && service !== "git-receive-pack") {
      return new Response("Use a git client\n", { status: 403 });
    }
    const { head } = await history(c.env, spaceOf(c), await reader(c));
    const capabilities = service === "git-upload-pack"
      ? "no-progress symref=HEAD:refs/heads/main agent=xmatrix"
      : "report-status agent=xmatrix";
    return new Response(advertise(service, head, capabilities), {
      headers: { "content-type": `application/x-${service}-advertisement`, ...NO_STORE },
    });
  });

  routes.post("/git/:space/git-upload-pack", {}, async ({ c }) => {
    const authUser = await reader(c);
    await c.req.arrayBuffer();
    const { objects } = await history(c.env, spaceOf(c), authUser);
    return new Response(concatBytes([pktLine("NAK\n"), await writePack(objects)]), {
      headers: { "content-type": "application/x-git-upload-pack-result", ...NO_STORE },
    });
  });

  routes.post("/git/:space/git-receive-pack", {}, async ({ c }) => {
    const spaceId = spaceOf(c);
    const authUser = await reader(c);
    const { commands, pack } = readCommands(new Uint8Array(await c.req.arrayBuffer()));
    const current = await history(c.env, spaceId, authUser);
    const report = async (): Promise<string> => {
      const command = commands[0];
      if (commands.length !== 1 || command?.ref !== MAIN) return "only refs/heads/main can be pushed";
      if (command.to === ZERO) return "the pages cannot be deleted";
      if (command.from !== (current.head ?? ZERO)) return "fetch first: the pages changed";
      try {
        await applyPush(c.env, spaceId, authUser, current, command.to, await readPack(pack, current.objects));
        return "";
      } catch (error) {
        if (error instanceof Refused || error instanceof PageControlError) return error.message;
        throw error;
      }
    };
    const refusal = await report();
    const ref = commands[0]?.ref ?? MAIN;
    return new Response(
      concatBytes([pktLine("unpack ok\n"), pktLine(refusal ? `ng ${ref} ${refusal}\n` : `ok ${ref}\n`), pktLine(null)]),
      { headers: { "content-type": "application/x-git-receive-pack-result", ...NO_STORE } },
    );
  });
}
