/** Shared tiny helpers for GitHub fact message IDs and metadata parsing. */

export function nonEmptyFactString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

export function isoFactTimestamp(value: unknown): string | undefined {
  const trimmed = nonEmptyFactString(value);
  return trimmed && Number.isFinite(Date.parse(trimmed)) ? trimmed : undefined;
}

export function boundedGitHubFactMessageId(prefix: string, repository: string, suffix: string): string {
  const repo = repository.trim().toLowerCase();
  const maxRepoLen = Math.max(1, 200 - prefix.length - suffix.length);
  return `${prefix}${repo.slice(0, maxRepoLen)}${suffix}`.slice(0, 200);
}
