import { appCredentialValueLimit } from "@xmatrix/db";
import { utf8ByteLength } from "@xmatrix/protocol";
import { ProviderRequestError } from "./http";

export interface AccountListField { providerId: string; field: string; invalid: { status: number; message: string } }

export function parseAccountList<T>(
  list: AccountListField, value: string | undefined,
  entry: (raw: Record<string, unknown>) => T | undefined, key: (item: T) => string,
): T[] {
  if (!value) return [];
  const fail = () => new ProviderRequestError(list.invalid.status, list.invalid.message);
  if (utf8ByteLength(value) > appCredentialValueLimit(list.providerId, list.field)) throw fail();
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { parsed = undefined; }
  if (!Array.isArray(parsed)) throw fail();
  const seen = new Set<string>();
  return parsed.map((raw: unknown) => {
    const item = raw && typeof raw === "object" && !Array.isArray(raw) ? entry(raw as Record<string, unknown>) : undefined;
    if (item === undefined || seen.has(key(item))) throw fail();
    seen.add(key(item));
    return item;
  });
}

export function serializeAccountList<T>(list: AccountListField, items: readonly T[], noun: string): string | null {
  if (!items.length) return null;
  const value = JSON.stringify(items), limit = appCredentialValueLimit(list.providerId, list.field);
  if (utf8ByteLength(value) > limit) {
    throw new ProviderRequestError(409, `the connected ${noun} exceed the ${limit / 1024} KiB this connection stores; remove one first`);
  }
  return value;
}
