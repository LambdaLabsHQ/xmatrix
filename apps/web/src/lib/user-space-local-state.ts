/** Personal device state requires both its reader and its Space. An old
 * Space-only key has no provable owner and is deliberately never adopted. */
export type UserSpaceLocalScope = { userId: string | null | undefined; spaceId: string | null | undefined };

export function readScopedStorage(key: string | null): string | null {
  if (!key || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function tryWriteScopedStorage(key: string | null, value: string): boolean {
  if (!key || typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function tryRemoveScopedStorage(key: string | null): boolean {
  if (!key || typeof window === "undefined") return false;
  try {
    const storage = window.localStorage;
    if (typeof storage.removeItem === "function") {
      storage.removeItem(key);
      return true;
    }
    return Reflect.deleteProperty(storage, key);
  } catch {
    return false;
  }
}

export function listScopedStorageKeys(prefix: string | null): readonly string[] {
  if (!prefix || typeof window === "undefined") return [];
  try {
    const storage = window.localStorage;
    const out: string[] = [];
    if (typeof storage.length === "number" && typeof storage.key === "function") {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (typeof k === "string" && k.startsWith(prefix)) out.push(k);
      }
      return out;
    }
    for (const k of Object.keys(storage)) {
      if (k.startsWith(prefix)) out.push(k);
    }
    return out;
  } catch {
    return [];
  }
}

export function writeScopedStorage(key: string | null, value: string): void {
  // A full or blocked store must not interrupt sending, searching or calling an Agent.
  tryWriteScopedStorage(key, value);
}

export function userSpaceLocalState<T>(name: string, decode: (value: unknown) => T | undefined) {
  const key = ({ userId, spaceId }: UserSpaceLocalScope) => userId && spaceId
    ? `xmatrix:user-space:${JSON.stringify([name, userId, spaceId])}` : null;
  return {
    read(scope: UserSpaceLocalScope): T | undefined {
      const text = readScopedStorage(key(scope));
      if (!text) return undefined;
      try {
        return decode(JSON.parse(text));
      } catch {
        return undefined;
      }
    },
    write(scope: UserSpaceLocalScope, value: T): void {
      writeScopedStorage(key(scope), JSON.stringify(value));
    },
  };
}
