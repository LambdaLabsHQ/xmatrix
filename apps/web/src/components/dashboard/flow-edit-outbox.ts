/** One IndexedDB record per unsynced block, independent of the disposable
 * history cache. The operation id prevents a delayed ack in a second tab
 * from removing a newer attempt. No upload handles or access tokens. */
const STORE = "changes";

function openOutbox() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("xmatrix-flow-outbox", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: ["account", "block"] });
      store.createIndex("account", "account");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function flowEditOutbox(account: string) {
  // A burst of work shares one connection in this account. Release it as
  // soon as the last transaction completes, including on quota failure.
  let database: Promise<IDBDatabase> | undefined;
  let active = 0;
  async function transact<T>(mode: IDBTransactionMode, start: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    active++;
    let db: IDBDatabase | undefined;
    try {
      db = await (database ??= openOutbox());
      const tx = db.transaction(STORE, mode);
      return await new Promise<T>((resolve, reject) => {
        tx.onabort = () => reject(tx.error);
        const request = start(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
      });
    } finally {
      if (--active === 0) {
        database = undefined;
        db?.close();
      }
    }
  }
  return {
    async read(): Promise<unknown[]> {
      const rows = await transact("readonly", store => store.index("account").getAll(account));
      return rows.map(row => row.payload);
    },
    async put(block: string, op: string, payload: unknown) {
      await transact("readwrite", store => store.put({ account, block, op, payload }));
    },
    // Both success and failure are conditional on the operation in this
    // transaction. A different tab may have replaced or settled it already.
    async settle(block: string, op: string, failure?: unknown) {
      await transact("readwrite", store => {
        const key = [account, block];
        const request = store.get(key);
        request.onsuccess = () => {
          if (request.result?.op !== op) return;
          if (failure === undefined) store.delete(key);
          else store.put({ account, block, op, payload: failure });
        };
        return request;
      });
    },
    async clear() {
      await transact("readwrite", store => {
        const request = store.index("account").getAllKeys(account);
        request.onsuccess = () => { for (const key of request.result) store.delete(key); };
        return request;
      });
    },
  };
}

export const flowChangesStorageKey = (account: string) => `xmatrix:flow-changes:v1:${account}`;

export function flowChangesTabStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try { return typeof window === "undefined" ? null : window.sessionStorage; } catch { return null; }
}

export async function clearFlowChanges(account?: string | null): Promise<void> {
  if (!account) return;
  try { flowChangesTabStorage()?.removeItem(flowChangesStorageKey(account)); } catch { /* storage disabled */ }
  if (typeof indexedDB !== "undefined") {
    await flowEditOutbox(account).clear().catch(() => undefined);
  }
}
