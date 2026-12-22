import { stripRepoPrefix, trimRepositoryCatalog } from "#mbt/db_core";
import { githubRepositoryReference, type RegistrationResourceLimits } from "@xmatrix/protocol";

/** The repositories Jev may choose among. It is information for a choice, not
 * an authorization: a `repo:` launch is passed to the runtime as the repository
 * to work in, and the Space's GitHub installation token is the only gate on
 * cloning, pushing or opening a pull request there. */
export interface RegistrationRepositoryCatalog {
  repositories: string[];
  /** Project purposes from the same catalog; background data, never authority. */
  descriptions?: Record<string, string>;
}
export type RegistrationRepositoryReader = (actorUserId: string) => Promise<RegistrationRepositoryCatalog | undefined>;

/** `repo:owner/name`, bare `owner/name`, and a GitHub URL name the same repository. */
export function registrationRepository(reference: string | undefined): string | undefined {
  if (!reference) return undefined;
  const github = githubRepositoryReference(stripRepoPrefix(reference));
  return github ? `${github.owner}/${github.repo}` : undefined;
}

/** A repository is not a machine-local directory grant: a single `repo:`
 * workspace passes through without being listed in the owner's grant. */
export function registrationResourcesWithinOwnerScope(requested: RegistrationResourceLimits): RegistrationResourceLimits {
  const repository = requested.workspaces.length === 1 ? registrationRepository(requested.workspaces[0]) : undefined;
  return repository ? { ...requested, workspaces: [] } : requested;
}

function repositoryCatalogForSummon(catalog: RegistrationRepositoryCatalog | undefined):
  RegistrationRepositoryCatalog | undefined {
  if (!catalog) return undefined;
  const descEntries = catalog.descriptions ? Object.entries(catalog.descriptions) : [];
  const trimmed = trimRepositoryCatalog(
    catalog.repositories,
    Boolean(catalog.descriptions),
    descEntries.map(([k]) => k),
    descEntries.map(([, v]) => v),
  );
  if (!trimmed.has_descriptions) {
    return { repositories: trimmed.repositories };
  }
  const descriptions: Record<string, string> = {};
  for (let i = 0; i < trimmed.desc_keys.length; i += 1) {
    descriptions[trimmed.desc_keys[i]!] = trimmed.desc_values[i]!;
  }
  return { repositories: trimmed.repositories, descriptions };
}

/** The repositories a summon offers Jev. One that names its `repo:` offers
 * exactly that repository and reads no catalog; otherwise the catalog is read,
 * and a read that fails offers no repository rather than refusing the launch. */
export function summonRepositoryCatalog(reader: RegistrationRepositoryReader | undefined, actorUserId: string,
  repo: string | undefined): Promise<RegistrationRepositoryCatalog | undefined> | undefined {
  const named = registrationRepository(repo);
  if (named) return Promise.resolve({ repositories: [named] });
  return reader?.(actorUserId).then(repositoryCatalogForSummon, () => undefined);
}
