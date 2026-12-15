/** One IndexedDB record per unsynced block, independent of the disposable
 * history cache. The operation id prevents a delayed ack in a second tab
 * from removing a newer attempt. No upload handles or access tokens. */
const STORE = "changes";
let database: Promise<IDBDatabase> | undefined;

function openOutbox() {
  if (database) return database;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("xmatrix-flow-outbox", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: ["account", "block"] });
      store.createIndex("account", "account");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); database = undefined; };
      resolve(db);
    };
  });
  database = opening;
  void opening.catch(() => { database = undefined; });
  return opening;
}

async function transact<T>(mode: IDBTransactionMode, start: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openOutbox();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    tx.onabort = () => reject(tx.error);
    const request = start(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
  });
}

export function flowEditOutbox(account: string) {
  return {
    async read(): Promise<unknown[]> {
      const rows = await transact("readonly", store => store.index("account").getAll(account));
      return rows.map(row => row.payload);
    },
    async put(block: string, op: string, payload: unknown) {
      await transact("readwrite", store => store.put({ account, block, op, payload }));
    },
    async remove(block: string, op: string) {
      await transact("readwrite", store => {
        const key = [account, block];
        const request = store.get(key);
        request.onsuccess = () => {
          if (request.result?.op === op) store.delete(key);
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
