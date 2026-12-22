/**
 * The page store's git view as an Open Knowledge Format bundle (v0.2).
 */
import {
  okfAgentNameSlugRaw,
  okfConceptDocument,
  okfFormatActor,
  okfFrontmatterTitle,
  okfIndexDocument,
  okfIsReservedFile,
  okfPageDescription,
  okfSplitFrontmatter,
  okfUnlinkPages,
} from "#mbt/runtime_policies";
import { trimOuterChar } from "@xmatrix/core-mbt";

/** Filenames OKF reserves at every level; they are never pages. */
export const OKF_RESERVED = new Set(["index.md", "log.md"]);

export function isReservedFile(path: string): boolean {
  return okfIsReservedFile(path);
}

export interface PageConcept {
  pageId: string;
  title: string;
  revision: number;
  body: string;
  author: { kind: string; id: string; label: string };
  createdAt: string;
  resource: string;
}

/** An actor in OKF's convention (§7): `human:<id>` for a person, `<producer>/<version>` for an Agent. */
export function okfActor(author: PageConcept["author"]): string {
  if (author.kind === "user") return okfFormatActor("user", author.id, "");
  const name = trimOuterChar(okfAgentNameSlugRaw(author.label.normalize("NFC")), "-");
  return okfFormatActor(author.kind, author.id, name);
}

/** The first sentence-bearing line of a page, as the concept's one-line description. */
export function pageDescription(body: string): string | null {
  return okfPageDescription(body) ?? null;
}

function mapEntries(map: ReadonlyMap<string, string>): { keys: string[]; vals: string[] } {
  const keys: string[] = [];
  const vals: string[] = [];
  for (const [k, v] of map.entries()) {
    keys.push(k);
    vals.push(v);
  }
  return { keys, vals };
}

/** The inverse of `linkPages`: links to page files in the bundle read as `page:<id>` again. */
export function unlinkPages(body: string, file: string, pageByFile: ReadonlyMap<string, string>): string {
  const { keys, vals } = mapEntries(pageByFile);
  return okfUnlinkPages(body, file, keys, vals);
}

/** A page as an OKF concept document: frontmatter xMatrix writes, then the page's text. */
export function conceptDocument(page: PageConcept, fileOf: ReadonlyMap<string, string>): string {
  const { keys, vals } = mapEntries(fileOf);
  return okfConceptDocument(
    {
      pageId: page.pageId,
      title: page.title,
      revision: page.revision,
      body: page.body,
      actor: okfActor(page.author),
      createdAt: page.createdAt,
      resource: page.resource,
    },
    keys,
    vals,
  );
}

/** A document's frontmatter block (with its fences) and the text after it; no block reads as all text. */
export function splitFrontmatter(text: string): { frontmatter: string | null; body: string } {
  const res = okfSplitFrontmatter(text);
  return { frontmatter: res.frontmatter ?? null, body: res.body };
}

/** A frontmatter block's top-level `title`, quoted or plain. */
export function frontmatterTitle(frontmatter: string | null): string | null {
  return okfFrontmatterTitle(frontmatter ?? undefined) ?? null;
}

/** `name` is a file or directory name pagePaths wrote: a slug, safe in a link as it is. */
export interface IndexEntry { name: string; title: string; description: string | null; directory: boolean }

/** A directory's `index.md` (§8): one section listing its pages and the directories below them. */
export function indexDocument(heading: string, entries: readonly IndexEntry[], root: boolean): string {
  return okfIndexDocument(
    heading,
    entries.map((e) => ({
      name: e.name,
      title: e.title,
      description: e.description ?? undefined,
      directory: e.directory,
    })),
    root,
  );
}
