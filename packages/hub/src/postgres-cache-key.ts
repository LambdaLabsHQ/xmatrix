export interface PostgresCacheKeyBinding {
  readonly connectionString?: string;
  readonly host?: string;
  readonly port?: number;
  readonly user?: string;
  readonly database?: string;
}

/**
 * Derives a stable isolate-level cache key for a Cloudflare Hyperdrive or
 * PostgreSQL binding.
 *
 * Per `@cloudflare/workers-types`, Hyperdrive's `host` and `password` (and
 * therefore `connectionString`) are randomly generated per Worker request,
 * whereas `user` and `database` remain constant for the configured Hyperdrive
 * target. Keying isolate Maps on raw `connectionString` therefore caused a
 * 100% miss rate and unbounded Map growth in production.
 *
 * - For Hyperdrive (`*.hyperdrive.local`): key on `hyperdrive|<shard>|<user>|<db>`.
 * - For direct/test Postgres URLs: key on `direct|<shard>|<host>:<port><path>`,
 *   preserving full isolation across distinct test ports and database names.
 */
export function stablePostgresCacheKey(
  binding: PostgresCacheKeyBinding | string | undefined,
  shardId?: string,
): string | undefined {
  const normalizedShard = shardId?.trim() || "";
  const raw = typeof binding === "string" ? binding.trim() : binding?.connectionString?.trim();
  const explicitHost = typeof binding === "string" ? undefined : binding?.host?.trim();
  const explicitUser = typeof binding === "string" ? undefined : binding?.user?.trim();
  const explicitDb = typeof binding === "string" ? undefined : binding?.database?.trim();

  if (explicitHost && explicitUser && explicitDb && explicitHost.toLowerCase().endsWith(".hyperdrive.local")) {
    return `hyperdrive|${normalizedShard}|${explicitUser}|/${explicitDb}`;
  }

  if (raw) {
    try {
      const parsed = new URL(raw);
      const hostname = parsed.hostname.toLowerCase();
      if (hostname.endsWith(".hyperdrive.local")) {
        return `hyperdrive|${normalizedShard}|${parsed.username}|${parsed.pathname}`;
      }
      const port = parsed.port || "5432";
      return `direct|${normalizedShard}|${hostname}:${port}${parsed.pathname}`;
    } catch {
      const atIdx = raw.lastIndexOf("@");
      const target = atIdx >= 0 ? raw.slice(atIdx + 1) : raw;
      return `raw|${normalizedShard}|${target}`;
    }
  }

  if (explicitHost && explicitDb) {
    const port = typeof binding !== "string" && binding?.port ? String(binding.port) : "5432";
    return `direct|${normalizedShard}|${explicitHost.toLowerCase()}:${port}/${explicitDb}`;
  }
  return undefined;
}
